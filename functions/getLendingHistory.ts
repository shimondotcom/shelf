import { createClientFromRequest } from '../server/client.js';
import { pastLoans } from "./shared/history.ts";

// Books the signed-in person lent or borrowed that have since been returned.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Service role: a borrower can't read the lender's book or library directly.
    return Response.json({ loans: await pastLoans(api.asServiceRole.entities, user.email) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
