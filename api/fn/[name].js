// POST /api/fn/:name — replaces api.functions.invoke(name, payload)
import { handlers } from '../../server/registry.js';
import { setRegistry, runHandler, contextFromRequest } from '../../server/client.js';
import { INTERNAL_ONLY } from '../../server/access.js';

// lib/entities.js reads objects with $-keys as query operators, so { token: { $ne: null } }
// would match any row. Nothing on the site sends those.
const hasOperator = (v) => !!v && typeof v === 'object'
  && Object.entries(v).some(([k, x]) => (!Array.isArray(v) && k.startsWith('$')) || hasOperator(x));

setRegistry(handlers);
export const maxDuration = 60;

export async function POST(request) {
  const name = new URL(request.url).pathname.split('/').pop();
  const handler = Object.hasOwn(handlers, name) && handlers[name];
  if (!handler || INTERNAL_ONLY.has(name)) {
    return Response.json({ error: `Function ${name} not found` }, { status: 404 });
  }
  const body = await request.clone().json().catch(() => null);
  if (hasOperator(body)) return Response.json({ error: 'Invalid request' }, { status: 400 });
  try {
    const ctx = { ...contextFromRequest(request), name };
    const res = await runHandler(handler, request, ctx);
    // Not signed out, just not in yet. A 401 would make the browser try to sign in again.
    if (res.status === 401 && ctx.waitlisted) return Response.json({ error: "You're on the waitlist." }, { status: 403 });
    return res;
  } catch (e) {
    console.error(name, e);
    return Response.json({ error: e.message || 'Server error' }, { status: e.status || 500 });
  }
}
