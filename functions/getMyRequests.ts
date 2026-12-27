import { createClientFromRequest } from '../server/client.js';
import { normEmail } from "./shared/groups.ts";
import { ownRequest } from "./shared/publicShelf.ts";

// The books the signed-in person asked for and got a yes to. The browser can't read these rows
// itself, because they hold the owner's address.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const emails = [...new Set([user.email, normEmail(user.email)])];
    const requests = await api.asServiceRole.entities.LendingRequest
      .filter({ requester_email: { $in: emails }, status: 'approved' }, '-created_date', 50);
    return Response.json({ requests: requests.map(ownRequest) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
