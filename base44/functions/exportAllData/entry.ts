import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// TEMPORARY — one-time full data export for the move off Base44.
// Admin-only. Returns every entity (including User) as JSON.
// Delete this function once the migration is verified.

const ENTITIES = [
  'User', 'Library', 'Book', 'LendingRequest', 'LendingHistory', 'Waitlist',
  'Notification', 'NotificationQueue', 'Connection', 'Review', 'GuestLoan',
  'ExtensionRequest', 'LendingGroup', 'GroupMembership', 'GroupInvitation',
  'GroupJoinRequest', 'EmailPreference', 'EmailTemplate',
];

const PAGE = 500;

async function listAll(entity) {
  const out = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = await entity.list('created_date', PAGE, skip);
    out.push(...page);
    if (page.length < PAGE) break;
  }
  return out;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me || me.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    let only = null;
    try {
      const body = await req.json();
      if (body && Array.isArray(body.entities)) only = body.entities;
    } catch (_) { /* no body */ }

    const data = {};
    const counts = {};
    for (const name of ENTITIES) {
      if (only && !only.includes(name)) continue;
      const rows = await listAll(base44.asServiceRole.entities[name]);
      data[name] = rows;
      counts[name] = rows.length;
    }

    return Response.json({
      exported_at: new Date().toISOString(),
      exported_by: me.email,
      counts,
      data,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
