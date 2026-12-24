// GET /api/cron/:job — runs one of the scheduled jobs (Vercel Cron).
import { handlers } from '../../server/registry.js';
import { setRegistry, invokeFunction } from '../../server/client.js';
import { CRON_JOBS } from '../../server/access.js';

setRegistry(handlers);
export const maxDuration = 300;

export async function GET(request) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const job = new URL(request.url).pathname.split('/').pop();
  // Off unless CRONS_ENABLED=true, so preview deployments never send reminders.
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
