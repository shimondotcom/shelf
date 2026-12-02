// Ported from base44/functions/sendNewBooksNotification/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { renderEmail, paragraph, sectionTitle, coverGrid, divider, esc } from "../shared/emailLayout.js";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";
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
    const { to, sender_name, library_name, new_books = [], shelf_url } = await req.json();
    if (!to || !sender_name || !shelf_url) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (new_books.length === 0) {
      return Response.json({ error: "No new books to notify about" }, { status: 400 });
    }
    const appUrl = Deno.env.get("BASE44_APP_URL") || "https://shelf.is";
    const previewBooks = new_books.slice(0, 6).map((book) => {
      let imageUrl = book.cover_image;
      if (imageUrl && !imageUrl.startsWith("http://") && !imageUrl.startsWith("https://")) {
        imageUrl = imageUrl.startsWith("/") ? appUrl + imageUrl : appUrl + "/" + imageUrl;
      }
      if (imageUrl && imageUrl.includes("media.base44.com") && !imageUrl.startsWith("http")) {
        imageUrl = "https://" + imageUrl;
      }
      return { title: book.title, author: book.author, cover: imageUrl, url: shelf_url };
    });
    const n = new_books.length;
    const subject = `\u{1F4DA} ${sender_name} added ${n} new book${n !== 1 ? "s" : ""} to their shelf!`;
    const body = renderEmail({
      preheader: `Their shelf just got bigger. See what ${sender_name} added.`,
      eyebrow: "New books",
      heading: `${sender_name} just added ${n} new book${n !== 1 ? "s" : ""}`,
      bodyHtml: paragraph(`Their shelf just got bigger! Check out the latest additions to ${esc(sender_name)}'s library.${n > 6 ? ` And ${n - 6} more book${n - 6 !== 1 ? "s" : ""}...` : ""}`) + sectionTitle("New books added") + coverGrid(previewBooks),
      cta: { label: "Browse their full library", url: shelf_url },
      afterCtaHtml: divider() + paragraph(`Don't have an account yet? <a href="${shelf_url}" style="color:#1F4D3A;font-weight:600;">Create your free account &amp; share your books \u2192</a>`, { small: true, muted: true, margin: "0" }),
      footerNote: `You received this notification because you're connected with ${esc(sender_name)} on Shelf.<br><a href="${shelf_url}" style="color:#6B6257;text-decoration:underline;">Browse shelf</a> &nbsp;\xB7&nbsp; <a href="${appUrl}" style="color:#6B6257;text-decoration:underline;">Unsubscribe</a>`
    });
    await sendEmail({ to, subject, html: body });
    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
