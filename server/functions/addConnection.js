// Ported from base44/functions/addConnection/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { recipient_email } = await req.json();
    if (!recipient_email || !recipient_email.trim()) {
      return Response.json({ error: "Recipient email is required." }, { status: 400 });
    }
    const inviteeLower = recipient_email.trim().toLowerCase();
    const userLower = (user.email || "").toLowerCase();
    if (inviteeLower === userLower) {
      return Response.json({ error: "You can't add yourself." }, { status: 400 });
    }
    const all = await base44.asServiceRole.entities.Connection.list("-created_date", 1e3);
    const exists = all.find((c) => {
      const r = (c.requester_email || "").toLowerCase();
      const p = (c.recipient_email || "").toLowerCase();
      return r === userLower && p === inviteeLower || r === inviteeLower && p === userLower;
    });
    if (exists) {
      return Response.json({ connection: exists, alreadyExists: true });
    }
    const connection = await base44.asServiceRole.entities.Connection.create({
      requester_email: user.email,
      requester_name: user.full_name,
      recipient_email: recipient_email.trim(),
      status: "accepted"
    });
    const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";
    try {
      const libs = await base44.asServiceRole.entities.Library.filter({ owner_email: user.email });
      const library = libs && libs.length > 0 ? libs[0] : null;
      let bookPreviews = [];
      let totalBooks = 0;
      let availableBooks = 0;
      let shelfUrl = appUrl;
      if (library) {
        const allBooks = await base44.asServiceRole.entities.Book.filter({ library_id: library.id });
        totalBooks = allBooks.length;
        availableBooks = allBooks.filter((b) => b.status === "available").length;
        bookPreviews = allBooks.slice(0, 6).map((b) => ({
          title: b.title,
          author: b.author || "",
          cover_image: b.cover_image || ""
        }));
        const uname = library.owner_username || user.email.split("@")[0];
        shelfUrl = `${appUrl}/shelf/${uname}/${library.slug}`;
      }
      await base44.functions.invoke("sendShelfInviteEmail", {
        to: recipient_email.trim(),
        sender_name: user.full_name || user.email,
        library_name: library ? library.name : "their shelf",
        book_previews: bookPreviews,
        total_books: totalBooks,
        available_books: availableBooks,
        shelf_url: shelfUrl,
        invite_url: `${appUrl}/welcome?invite=1`
      });
    } catch (emailErr) {
      console.error("Invite email failed (non-blocking):", emailErr.message);
    }
    return Response.json({ connection });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
