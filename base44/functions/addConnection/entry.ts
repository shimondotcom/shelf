import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { recipient_email } = await req.json();
    if (!recipient_email || !recipient_email.trim()) {
      return Response.json({ error: 'Recipient email is required.' }, { status: 400 });
    }

    const inviteeLower = recipient_email.trim().toLowerCase();
    const userLower = (user.email || '').toLowerCase();

    if (inviteeLower === userLower) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }

    // Service role: case-mismatched emails aren't hidden by case-sensitive RLS.
    const all = await base44.asServiceRole.entities.Connection.list('-created_date', 1000);
    const exists = all.find(c => {
      const r = (c.requester_email || '').toLowerCase();
      const p = (c.recipient_email || '').toLowerCase();
      return (r === userLower && p === inviteeLower) || (r === inviteeLower && p === userLower);
    });
    if (exists) {
      return Response.json({ connection: exists, alreadyExists: true });
    }

    const connection = await base44.asServiceRole.entities.Connection.create({
      requester_email: user.email,
      requester_name: user.full_name,
      recipient_email: recipient_email.trim(),
      status: 'accepted',
    });

    return Response.json({ connection });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});