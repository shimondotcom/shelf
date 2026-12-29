import { createClientFromRequest } from '../server/client.js';
import { normEmail } from "./shared/groups.ts";
import { stillWaiting } from "./shared/handover.ts";
import { ownRequest } from "./shared/publicShelf.ts";

// The books the signed-in person asked for and doesn't have yet, waiting for an answer or approved. The browser can't read these rows
// itself, because they hold the owner's address.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const emails = [...new Set([user.email, normEmail(user.email)])];
    const { LendingHistory, LendingRequest } = api.asServiceRole.entities;
    const requests = await LendingRequest.filter({ requester_email: { $in: emails }, status: { $in: ['pending', 'approved'] } }, '-created_date', 50);
    const loans = requests.length ? await LendingHistory.filter({ book_id: { $in: [...new Set(requests.map((r) => r.book_id))] } }, '-created_date', 500) : [];
    return Response.json({ requests: requests.filter((r) => stillWaiting(r, loans)).map(ownRequest) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
