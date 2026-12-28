// Shelf's data client, backed by Supabase + Vercel functions.
// Keeps the same surface (`api.entities.*`, `api.auth.*`, `api.functions.invoke`,
// `api.integrations.Core.*`) so the rest of the app is unchanged.
import { createClient } from '@supabase/supabase-js';
import { createEntities, EntityError } from '../../lib/entities.js';
import { t, tServer } from '@/i18n';

// Pinned so sessions survive moving VITE_SUPABASE_URL to the custom domain
// (auth.shelf.is). supabase-js otherwise derives the key from the URL's
// hostname, and changing it would sign every user out.
const STORAGE_KEY = 'sb-uaxgvfogsennfnrrtvmr-auth-token';

// Quick guess, before the session is checked. Not proof that anyone is signed in.
export const hasSavedSession = () => {
  try { return !!localStorage.getItem(STORAGE_KEY); } catch { return false; }
};

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce',
      storageKey: STORAGE_KEY,
    },
  },
);

async function session() {
  const { data } = await supabase.auth.getSession();
  return data.session || null;
}

let meCache = null;
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED') meCache = null;
});

async function loadMe() {
  const s = await session();
  if (!s) throw new EntityError('Not authenticated', 401);
  const [{ data, error }, partner] = await Promise.all([
    supabase.from('users').select('*').eq('auth_user_id', s.user.id).maybeSingle(),
    supabase.rpc('shelf_partner'), // whoever shares their shelf (src/lib/sharedShelf.js)
  ]);
  if (error) throw new EntityError(error.message, 500);
  if (!data) throw new EntityError('User not registered', 403);
  if (data.disabled) throw new EntityError('Account disabled', 403);
  const { extra, ...rest } = data;
  if (partner.error) console.error('Could not check for a shared shelf', partner.error.message);
  return { ...(extra || {}), ...rest, shelf_partner: partner.data || null };
}

const me = () => (meCache ||= loadMe().catch((e) => { meCache = null; throw e; }));

const callFunction = (name, payload, s) => fetch(`/api/fn/${name}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: `Bearer ${s.access_token}` } : {}) },
  body: JSON.stringify(payload || {}),
});

async function invoke(name, payload) {
  const s = await session();
  let res = await callFunction(name, payload, s);
  if (res.status === 401 && s) {
    // The session can be ended elsewhere while this browser still holds a token that looks
    // valid. Refreshing gets a working token, or tells us the session is gone.
    const { data, error } = await supabase.auth.refreshSession();
    if (data.session) res = await callFunction(name, payload, data.session);
    // supabase-js keeps a dead session until its token expires, so clear it here. Other
    // statuses are temporary (offline, rate limited) and shouldn't sign anyone out.
    else if ([400, 401, 403].includes(error?.status)) await supabase.auth.signOut({ scope: 'local' });
  }
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    // Screens show this text, so put it in the visitor's language.
    const message = data?.error ? tServer(data.error) : t('Request failed ({status})', { status: res.status });
    throw new EntityError(message, res.status, data?.error ? { ...data, error: message } : data);
  }
  return { data, status: res.status };
}

const loginUrl = (next) => `/login?next=${encodeURIComponent(next || window.location.href)}`;

export const api = {
  entities: createEntities(supabase, {
    browser: true,
    getActor: async () => { try { const u = await me(); return { email: u.email, id: u.id }; } catch { return null; } },
  }),

  auth: {
    me,
    async isAuthenticated() { return !!(await session()); },
    // For pages that need an account: sends signed-out visitors to the login page and says so.
    async redirectIfSignedOut(error) {
      if (error?.status !== 401 || await session()) return false;
      window.location.replace(loginUrl());
      return true;
    },
    redirectToLogin(next) { window.location.href = loginUrl(next); },
    async logout(redirectTo) {
      // Only this browser; the default would sign the person out on all their devices.
      await supabase.auth.signOut({ scope: 'local' });
      meCache = null;
      if (redirectTo) window.location.href = redirectTo;
    },
    // Ends this person's sign-ins everywhere except in this browser.
    async signOutElsewhere() {
      // signOut reports success even when the server refuses this browser's own session and
      // ends nothing, so make sure the session is good first.
      const { error: noSession } = await supabase.auth.getUser();
      if (noSession) throw noSession;
      const { error } = await supabase.auth.signOut({ scope: 'others' });
      if (error) throw error;
    },
    // Reads the account again, after something else than updateMe changed it.
    refreshMe() { meCache = null; return me(); },
    async updateMe(data) {
      const u = await me();
      const { role, email, id, auth_user_id, shelf_partner: _, ...safe } = data || {};
      const { shelf_partner } = u;
      const updated = { ...(await api.entities.User.update(u.id, safe)), shelf_partner };
      meCache = Promise.resolve(updated);
      return updated;
    },
    // Uploads and saves a profile photo, or removes it when file is null. Returns its URL.
    async savePhoto(file) {
      const file_url = file ? (await api.integrations.Core.UploadFile({ file })).file_url : null;
      const { avatar_url } = (await invoke('setProfilePhoto', { file_url })).data;
      meCache = null;
      return avatar_url;
    },
    // The language for the site and for every email we send this person. It's also kept on
    // the login, because Supabase Auth sends the sign-in codes and only sees that.
    async saveLanguage(language) {
      await Promise.all([
        this.updateMe({ locale: language }),
        supabase.auth.updateUser({ data: { language } }).then(({ error }) => { if (error) throw error; }),
      ]);
    },
    async deleteMe() {
      await invoke('_deleteMe', {});
      await supabase.auth.signOut();
      meCache = null;
    },
  },

  groups: {
    // Uploads and saves a group's photo, or removes it when file is null. Admins only.
    async savePhoto(group_id, file) {
      const photo_url = file ? (await api.integrations.Core.UploadFile({ file })).file_url : null;
      await invoke('updateLendingGroup', { group_id, photo_url });
    },
  },

  functions: { invoke },

  integrations: {
    Core: {
      async UploadFile({ file }) {
        const s = await session();
        if (!s) throw new EntityError('Not authenticated', 401);
        const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `uploads/${s.user.id}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from('covers').upload(path, file, { contentType: file.type || 'image/jpeg' });
        if (error) throw new EntityError(error.message, 400);
        return { file_url: supabase.storage.from('covers').getPublicUrl(path).data.publicUrl };
      },
    },
  },

  analytics: { track() {} },
};
