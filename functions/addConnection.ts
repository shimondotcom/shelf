import { createClientFromRequest } from '../server/client.js';
import { normEmail, personName, publicEmail } from "./shared/groups.ts";
import { requestFriend } from "./shared/friends.ts";

const INVITE_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;

// Returns whether the email went out. A failure doesn't fail the request.
async function sendInvite(api, user, email) {
  const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
  try {
    const [library] = await api.asServiceRole.entities.Library.filter({ owner_email: user.email });
    const books = library ? await api.asServiceRole.entities.Book.filter({ library_id: library.id }) : [];
    const shared = books.filter((b) => b.status !== 'personal');

    const { data } = await api.functions.invoke("sendShelfInviteEmail", {
      to: email,
      sender_name: personName(user.full_name, user.email),
      book_previews: shared.slice(0, 6).map((b) => ({ title: b.title, author: b.author || "", cover_image: b.cover_image || "" })),
      total_books: shared.length,
      available_books: shared.filter((b) => b.status === "available").length,
      invite_url: `${appUrl}/welcome?invite=1`,
    });
    return !!data?.success && !data.skipped;
  } catch (emailErr) {
    console.error("Invite email failed (non-blocking):", emailErr.message);
    return false;
  }
}

// Asks someone to be friends, by email. They have to accept (respondFriendRequest).
// Friends from before requests needed a yes may never have made an account (not_joined). They
// get an invitation only with invite: true, at most once a week.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { recipient_email, invite } = await req.json();
    const email = String(recipient_email || '').trim();
    if (!email) return Response.json({ error: 'Recipient email is required.' }, { status: 400 });
    if (email.toLowerCase() === (user.email || '').toLowerCase()) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }

    const { status, already, connection } = await requestFriend(api, user, { email }, { asked_by_email: true });
    if (already && normEmail(connection.requester_email) === normEmail(user.email) && publicEmail(email)) {
      const { User, Connection } = api.asServiceRole.entities;
      const [account] = await User.filter({ email: normEmail(email) }, null, 1);
      if (!account) {
        const invited = Date.now() - Date.parse(connection.invited_again_at || 0) < INVITE_AGAIN_MS;
        if (!invite || invited) return Response.json({ status, alreadyExists: true, not_joined: true, invited });
        const sent = await sendInvite(api, user, normEmail(email));
        if (sent) await Connection.update(connection.id, { invited_again_at: new Date().toISOString() });
        return Response.json({ status, alreadyExists: true, not_joined: true, invited: sent, failed: !sent });
      }
    }
    if (status !== 'requested') return Response.json({ status, alreadyExists: !!already });

    await sendInvite(api, user, email);
    return Response.json({ status });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
