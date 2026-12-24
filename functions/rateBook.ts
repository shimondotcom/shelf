import { createClientFromRequest } from '../server/client.js';
import { rateBook } from "./shared/history.ts";

// The borrower rates a book they returned, 1-5 stars.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { loan_id, rating } = await req.json();
    const { status, ...result } = await rateBook(api.asServiceRole.entities, user.email, loan_id, rating);
    return Response.json(result, { status: status || 200 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
