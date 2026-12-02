// POST /api/fn/:name — replaces base44.functions.invoke(name, payload)
import { handlers } from '../../server/registry.js';
import { setRegistry, runHandler, contextFromRequest } from '../../server/base44.js';
import { INTERNAL_ONLY } from '../../server/access.js';

setRegistry(handlers);
export const maxDuration = 60;

export async function POST(request) {
  const name = new URL(request.url).pathname.split('/').pop();
  const handler = handlers[name];
  if (!handler || INTERNAL_ONLY.has(name)) {
    return Response.json({ error: `Function ${name} not found` }, { status: 404 });
  }
  try {
    return await runHandler(handler, request, contextFromRequest(request));
  } catch (e) {
    console.error(name, e);
    return Response.json({ error: e.message || 'Server error' }, { status: e.status || 500 });
  }
}
