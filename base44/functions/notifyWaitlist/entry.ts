import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    // Called from automation (entity event) or directly
    const book_id = body.book_id || body.event?.entity_id || body.data?.id;
    const book_title = body.book_title || body.data?.title || "A book";

    const waitlist = await base44.asServiceRole.entities.Waitlist.filter({ book_id, notified: false });

    if (!waitlist.length) return Response.json({ notified: 0 });

    await Promise.all(waitlist.map(async (entry) => {
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: entry.email,
        subject: `"${book_title}" is now available on Shelf!`,
        body: `Hi ${entry.name || "there"},\n\nGreat news! "${book_title}" is now available to borrow.\n\nHead to Shelf to request it before someone else does!\n\n— The Shelf Team`,
      });
      await base44.asServiceRole.entities.Waitlist.update(entry.id, { notified: true });
    }));

    return Response.json({ notified: waitlist.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});