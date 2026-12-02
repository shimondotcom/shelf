// GET /api/cron/:job — Vercel Cron replacement for the 8 scheduled Base44 workflows.
import { handlers } from '../../server/registry.js';
import { setRegistry, invokeFunction } from '../../server/base44.js';
import { CRON_JOBS } from '../../server/access.js';

setRegistry(handlers);
export const maxDuration = 300;

export async function GET(request) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const job = new URL(request.url).pathname.split('/').pop();
  // Off until cutover so Base44 and Vercel never both send the same reminders.
  if (process.env.CRONS_ENABLED !== 'true') return Response.json({ job, skipped: 'CRONS_ENABLED is not true' });
  const fn = CRON_JOBS[job];
  if (!fn) return Response.json({ error: 'Unknown job' }, { status: 404 });
  try {
    const { data } = await invokeFunction(fn, {}, { service: true });
    return Response.json({ job, fn, result: data });
  } catch (e) {
    console.error(job, e);
    return Response.json({ job, error: e.message }, { status: 500 });
  }
}
