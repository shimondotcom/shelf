import { createClientFromRequest } from '../server/client.js';
import { personName } from "./shared/groups.ts";
import { requestFriend } from "./shared/friends.ts";

// Asks someone to be friends, by email. They have to accept (respondFriendRequest).
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { recipient_email } = await req.json();
    const email = String(recipient_email || '').trim();
    if (!email) return Response.json({ error: 'Recipient email is required.' }, { status: 400 });
    if (email.toLowerCase() === (user.email || '').toLowerCase()) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }

    const { status, already } = await requestFriend(api, user, { email }, { asked_by_email: true });
    if (status !== 'requested') return Response.json({ status, alreadyExists: !!already });

    // Send the email server-side so it reliably reaches Resend regardless of the client's
    // session/RLS. Non-blocking: email failures don't fail the request.
    const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
    try {
      const [library] = await api.asServiceRole.entities.Library.filter({ owner_email: user.email });
      const books = library ? await api.asServiceRole.entities.Book.filter({ library_id: library.id }) : [];
      const shared = books.filter((b) => b.status !== 'personal');

      await api.functions.invoke("sendShelfInviteEmail", {
        to: email,
        sender_name: personName(user.full_name, user.email),
        book_previews: shared.slice(0, 6).map((b) => ({ title: b.title, author: b.author || "", cover_image: b.cover_image || "" })),
        total_books: shared.length,
        available_books: shared.filter((b) => b.status === "available").length,
        invite_url: `${appUrl}/welcome?invite=1`,
      });
    } catch (emailErr) {
      console.error("Invite email failed (non-blocking):", emailErr.message);
    }

    return Response.json({ status });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
