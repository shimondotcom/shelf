import { createClientFromRequest } from '../server/client.js';
import { adminStats, PERIODS } from "./shared/adminStats.ts";
import { VIDEO_OPENED } from "./shared/video.ts";

const validZone = (zone) => {
  try { return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone; } catch { return "UTC"; }
};

// The numbers and lists on the admin page.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });

    const { days, zone } = await req.json().catch(() => ({}));
    const E = api.asServiceRole.entities;
    const names = {
      users: 'User', books: 'Book', libraries: 'Library', history: 'LendingHistory', connections: 'Connection',
      requests: 'LendingRequest', groups: 'LendingGroup', memberships: 'GroupMembership', joinRequests: 'GroupJoinRequest',
      events: 'DeweyEvent', reading: 'Reading', links: 'WhatsappLink', subscriptions: 'Subscription',
      stickers: 'BookSticker', stickerEvents: 'StickerEvent',
    };
    const [videos, bookcases, ...rows] = await Promise.all([E.UsageEvent.filter({ kind: VIDEO_OPENED }), E.BookcaseReport.filter({ status: 'waiting' }), ...Object.values(names).map((name) => E[name].list())]);
    const tables = { videos, bookcases, ...Object.fromEntries(Object.keys(names).map((key, i) => [key, rows[i]])) };
    return Response.json(adminStats(tables, { days: PERIODS.includes(days) ? days : PERIODS[0], zone: validZone(zone), cleared: user.admin_cleared }));
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
