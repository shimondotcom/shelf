// Shelf's data client, backed by Supabase + Vercel functions.
// Keeps the same surface (`api.entities.*`, `api.auth.*`, `api.functions.invoke`,
// `api.integrations.Core.*`) so the rest of the app is unchanged.
import { createClient } from '@supabase/supabase-js';
import { createEntities, EntityError } from '../../lib/entities.js';
import { t, tServer } from '@/i18n';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce',
      // Pinned so sessions survive moving VITE_SUPABASE_URL to the custom domain
      // (auth.shelf.is). supabase-js otherwise derives the key from the URL's
      // hostname, and changing it would sign every user out.
      storageKey: 'sb-uaxgvfogsennfnrrtvmr-auth-token',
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
  const { data, error } = await supabase.from('users').select('*').eq('auth_user_id', s.user.id).maybeSingle();
  if (error) throw new EntityError(error.message, 500);
  if (!data) throw new EntityError('User not registered', 403);
  if (data.disabled) throw new EntityError('Account disabled', 403);
  const { extra, ...rest } = data;
  return { ...(extra || {}), ...rest };
}

const me = () => (meCache ||= loadMe().catch((e) => { meCache = null; throw e; }));

async function invoke(name, payload) {
  const s = await session();
  const res = await fetch(`/api/fn/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: `Bearer ${s.access_token}` } : {}) },
    body: JSON.stringify(payload || {}),
  });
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
    getActor: async () => { try { const u = await me(); return { email: u.email, id: u.id }; } catch { return null; } },
  }),

  auth: {
    me,
    async isAuthenticated() { return !!(await session()); },
    redirectToLogin(next) { window.location.href = loginUrl(next); },
    async logout(redirectTo) {
      await supabase.auth.signOut();
      meCache = null;
      if (redirectTo) window.location.href = redirectTo;
    },
    async updateMe(data) {
      const u = await me();
      const { role, email, id, auth_user_id, ...safe } = data || {};
      const updated = await api.entities.User.update(u.id, safe);
      meCache = Promise.resolve(updated);
      return updated;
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

  functions: { invoke },

  integrations: {
    Core: {
      async UploadFile({ file }) {
        const s = await session();
        if (!s) throw new EntityError('Not authenticated', 401);
        const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `uploads/${s.user.id}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from('covers').upload(path, file, { contentType: file.type || undefined });
        if (error) throw new EntityError(error.message, 400);
        return { file_url: supabase.storage.from('covers').getPublicUrl(path).data.publicUrl };
      },
      async SendEmail(args) { return (await invoke('_sendEmail', args)).data; },
    },
  },

  analytics: { track() {} },
};
