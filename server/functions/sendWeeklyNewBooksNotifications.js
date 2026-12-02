// Ported from base44/functions/sendWeeklyNewBooksNotifications/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { renderEmail, paragraph, sectionTitle, coverGrid, subheading, divider, esc } from "../shared/emailLayout.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";
async function sendEmail({ to, subject, html }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to,
      subject,
      html
    })
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}
var stdin_default = (async (req) => {
  return Response.json({ success: true, disabled: true, reason: "Handled by the weekly digest" });
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== "admin") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const allLibraries = await base44.asServiceRole.entities.Library.list();
    let notificationsSent = 0;
    const oneWeekAgo = /* @__PURE__ */ new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    for (const library of allLibraries) {
      const allBooks = await base44.asServiceRole.entities.Book.filter({
        library_id: library.id
      });
      const newBooks = allBooks.filter((book) => {
        const createdDate = new Date(book.created_date);
        return createdDate >= oneWeekAgo && book.status === "available";
      });
      if (newBooks.length === 0) continue;
      const allConnections = await base44.asServiceRole.entities.Connection.filter({});
      const friendConnections = allConnections.filter(
        (c) => c.status === "accepted" && (c.requester_email.toLowerCase() === library.owner_email.toLowerCase() || c.recipient_email.toLowerCase() === library.owner_email.toLowerCase())
      );
      if (friendConnections.length === 0) continue;
      const friendEmails = friendConnections.map(
        (c) => c.requester_email.toLowerCase() === library.owner_email.toLowerCase() ? c.recipient_email : c.requester_email
      );
      const previewBooks = newBooks.slice(0, 6).map((book) => ({
        title: book.title,
        author: book.author || "",
        cover_image: book.cover_image || ""
      }));
      const shelfUrl = `${appUrl}/shelf/${library.owner_username || library.owner_email.split("@")[0]}/${library.slug}`;
      const signupUrl = `${appUrl}/welcome?invite=1`;
      const gridBooks = previewBooks.map((book) => {
        let imageUrl = book.cover_image;
        if (imageUrl && !imageUrl.startsWith("http://") && !imageUrl.startsWith("https://")) {
          imageUrl = imageUrl.startsWith("/") ? appUrl + imageUrl : appUrl + "/" + imageUrl;
        }
        if (imageUrl && imageUrl.includes("media.base44.com") && !imageUrl.startsWith("http")) {
          imageUrl = "https://" + imageUrl;
        }
        return { title: book.title, author: book.author, cover: imageUrl, url: `${appUrl}/library/${library.id}` };
      });
      const n = newBooks.length;
      const subject = `\u{1F4DA} ${library.owner_name} added ${n} new book${n !== 1 ? "s" : ""} to their shelf!`;
      const buildBody = (isRegistered) => renderEmail({
        appUrl,
        preheader: `Their shelf just got bigger. See what ${library.owner_name} added this week.`,
        eyebrow: "New this week",
        heading: `${library.owner_name} added ${n} new book${n !== 1 ? "s" : ""}`,
        bodyHtml: paragraph("Their shelf just got bigger! Check out the latest additions.") + sectionTitle("New this week") + coverGrid(gridBooks),
        cta: { label: "Browse their library", url: shelfUrl },
        afterCtaHtml: isRegistered ? "" : divider() + subheading(`Join ${esc(library.owner_name)} on Shelf. It's free.`) + paragraph("Create a free account to borrow books from friends, get notified about new arrivals, and share your own library.", { muted: true }) + `<a href="${signupUrl}" style="color:#1F4D3A;font-weight:700;">Create your free account \u2192</a>`,
        footerNote: `You received this notification because you're connected with ${esc(library.owner_name)} on Shelf.`
      });
      for (const friendEmail of friendEmails) {
        try {
          const existing = await base44.asServiceRole.entities.User.filter({ email: friendEmail.toLowerCase() }).catch(() => []);
          const isRegistered = (existing || []).length > 0;
          await sendEmail({ to: friendEmail, subject, html: buildBody(isRegistered) });
          notificationsSent++;
        } catch (err) {
          console.error(`Failed to send to ${friendEmail}:`, err);
        }
      }
    }
    return Response.json({ success: true, notificationsSent });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
