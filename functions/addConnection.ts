import { createClientFromRequest } from '../server/client.js';
import { personName } from "./shared/groups.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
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
    const all = await api.asServiceRole.entities.Connection.list('-created_date', 1000);
    const exists = all.find(c => {
      const r = (c.requester_email || '').toLowerCase();
      const p = (c.recipient_email || '').toLowerCase();
      return (r === userLower && p === inviteeLower) || (r === inviteeLower && p === userLower);
    });
    if (exists) {
      return Response.json({ connection: exists, alreadyExists: true });
    }

    const connection = await api.asServiceRole.entities.Connection.create({
      requester_email: user.email,
      requester_name: user.full_name,
      recipient_email: recipient_email.trim(),
      status: 'accepted',
    });

    // Send the invite email server-side so it reliably reaches Resend regardless
    // of the client's session/RLS. Non-blocking: email failures don't fail the add.
    const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
    try {
      const libs = await api.asServiceRole.entities.Library.filter({ owner_email: user.email });
      const library = libs && libs.length > 0 ? libs[0] : null;

      let bookPreviews = [];
      let totalBooks = 0;
      let availableBooks = 0;
      let shelfUrl = appUrl;

      if (library) {
        const allBooks = await api.asServiceRole.entities.Book.filter({ library_id: library.id });
        totalBooks = allBooks.length;
        availableBooks = allBooks.filter(b => b.status === "available").length;
        bookPreviews = allBooks.slice(0, 6).map(b => ({
          title: b.title,
          author: b.author || "",
          cover_image: b.cover_image || "",
        }));
        const uname = library.owner_username || user.email.split('@')[0];
        shelfUrl = `${appUrl}/shelf/${uname}/${library.slug}`;
      }

      await api.functions.invoke("sendShelfInviteEmail", {
        to: recipient_email.trim(),
        sender_name: personName(user.full_name, user.email),
        library_name: library ? library.name : "their shelf",
        book_previews: bookPreviews,
        total_books: totalBooks,
        available_books: availableBooks,
        shelf_url: shelfUrl,
        invite_url: `${appUrl}/welcome?invite=1`,
      });
    } catch (emailErr) {
      console.error("Invite email failed (non-blocking):", emailErr.message);
    }

    return Response.json({ connection });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});