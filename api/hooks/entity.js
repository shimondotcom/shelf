// POST /api/hooks/entity — called by the Postgres trigger on books (pg_net).
import { handlers } from '../../server/registry.js';
import { setRegistry, invokeFunction } from '../../server/base44.js';

setRegistry(handlers);

export async function POST(request) {
  if (request.headers.get('x-hook-secret') !== process.env.DB_HOOK_SECRET) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { data } = await invokeFunction('_entityHook', await request.json(), { service: true });
  return Response.json(data);
}
