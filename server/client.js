// Server-side `createClientFromRequest`: the client backend functions use.
// Lets the ported backend functions run unchanged on Vercel + Supabase.

import { createClient } from '@supabase/supabase-js';
import { createEntities, EntityError } from '../lib/entities.js';
import { sendEmail as resendSend } from './email.js';
import { isWaiting } from '../src/lib/inviteOnly.js';
import { WAITLIST_CAN } from './access.js';

// The ported functions read config with Deno.env.get(...)
if (!globalThis.Deno) globalThis.Deno = { env: { get: (k) => process.env[k] } };

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.SUPABASE_ANON_KEY;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(SUPABASE_URL, SERVICE_KEY, noSession);

// Per-request context: { token?, name?, actorEmail?, service? }. name: the function called.
// `waitlisted` is set when someone on the waitlist was turned away.
const contexts = new WeakMap();
let registry = null;
export function setRegistry(r) { registry = r; }

export function contextFromRequest(req) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null;
  return { token };
}

async function loadProfileByEmail(email) {
  if (!email) return null;
  const rows = await createEntities(admin).User.filter({ email: email.toLowerCase() }, null, 1);
  return rows[0] || null;
}

function buildClient(ctx) {
  let mePromise = null;
  const me = () => {
    if (!mePromise) {
      mePromise = (async () => {
        if (ctx.actorEmail) return loadProfileByEmail(ctx.actorEmail);
        if (!ctx.token) return null;
        const { data, error } = await admin.auth.getUser(ctx.token);
        if (error || !data?.user?.email) return null;
        const profile = await loadProfileByEmail(data.user.email);
        if (profile?.disabled) return null;
        if (isWaiting(profile, process.env.INVITE_ONLY_SINCE) && !WAITLIST_CAN.has(ctx.name)) {
          ctx.waitlisted = true;
          return null;
        }
        return profile;
      })();
    }
    return mePromise;
  };

  const userDb = ctx.token
    ? createClient(SUPABASE_URL, ANON_KEY, { ...noSession, global: { headers: { Authorization: `Bearer ${ctx.token}` } } })
    : admin;

  const actor = async () => {
    const u = await me();
    return u ? { email: u.email, id: u.id } : null;
  };

  const integrations = (asService) => ({
    Core: {
      async SendEmail({ to, subject, body, from_name }) {
        if (!asService && !(await me())) throw new EntityError('Unauthorized', 401);
        const html = /<[a-z][\s\S]*>/i.test(body || '') ? body : String(body || '').replace(/\n/g, '<br>');
        return resendSend({ to, subject, html, fromName: from_name });
      },
      // Loaded when needed: the AI library is large and few requests use it.
      InvokeLLM: async (args) => (await import('./llm.js')).invokeLLM(args),
    },
  });

  const functions = (childCtx) => ({
    invoke: (name, payload) => invokeFunction(name, payload, childCtx),
  });

  return {
    auth: {
      me,
      async updateMe(data) {
        const u = await me();
        if (!u) throw new EntityError('Unauthorized', 401);
        const { role, email, id, auth_user_id, ...safe } = data || {};
        return createEntities(admin).User.update(u.id, safe);
      },
    },
    entities: createEntities(userDb, { getActor: actor }),
    functions: functions(ctx),
    integrations: integrations(false),
    asServiceRole: {
      entities: createEntities(admin, { getActor: actor }),
      functions: functions({ service: true }),
      integrations: integrations(true),
    },
  };
}

export function createClientFromRequest(req) {
  return buildClient(contexts.get(req) || contextFromRequest(req));
}

// Run a ported handler with an explicit context.
export async function runHandler(handler, req, ctx) {
  contexts.set(req, ctx || contextFromRequest(req));
  return handler(req);
}

// In-process function-to-function call, mirroring api.functions.invoke (axios-style result).
export async function invokeFunction(name, payload, ctx = { service: true }) {
  const handler = registry?.[name];
  if (!handler) throw new EntityError(`Function ${name} not found`, 404);
  const req = new Request(`http://internal/api/fn/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const res = await runHandler(handler, req, ctx);
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new EntityError(data?.error || `Function ${name} failed`, res.status, data);
  return { data, status: res.status };
}
