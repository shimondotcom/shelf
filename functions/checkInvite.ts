import { createClientFromRequest } from '../server/client.js';
import { letInByEmail, stillWaiting, waiting } from "./shared/inviteOnly.ts";
import { joinByCode, readJoinCode } from "./shared/invites.ts";

// The website's waitlist page, while Shelf is invite-only.
//   {}         — were they invited by email?
//   { code }   — an invite link, or the code in it
// -> { in, reason?, name? }   reason: why the code didn't let them in
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const entities = api.asServiceRole.entities;
    if (!waiting(user)) return Response.json({ in: true });

    const { code } = await req.json();
    if (!code) return Response.json({ in: await letInByEmail(entities, user) });

    const text = String(code).slice(0, 2000);
    const found = text.match(/\/join\/([a-z0-9]{8})(?![a-z0-9])/i)?.[1].toUpperCase() || readJoinCode(text) || readJoinCode(`Join ${text.trim()}`);
    const r = found ? await joinByCode(entities, user, found) : { kind: 'invalid' };
    return Response.json({ in: !(await stillWaiting(entities, user)), reason: r.kind, name: r.name || '' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
