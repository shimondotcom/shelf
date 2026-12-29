// Generated from functions/cancelBorrowRequest.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { depositForRequest, depositsEnabled } from "../shared/deposits.js";
import { paragraph, strong } from "../shared/emailLayout.js";
import { emailKit, emailLang } from "../shared/emailLanguage.js";
import { normEmail, personName } from "../shared/groups.js";
import { roleIn, stillWaiting } from "../shared/handover.js";
import { BUCKET, deletePhotos } from "../shared/handoverPhoto.js";
import { household } from "../shared/household.js";
import { alsoEmail, channelNote, sendAlert } from "../shared/whatsappAlerts.js";
const APP_URL = Deno.env.get("APP_URL") || "https://shelf.is";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { request_id } = await req.json();
    const { entities } = api.asServiceRole;
    const lr = request_id ? await entities.LendingRequest.get(request_id).catch(() => null) : null;
    if (!lr || roleIn(lr, user.email) !== "borrower") return Response.json({ error: "Request not found." }, { status: 404 });
    const loans = lr.status === "approved" ? await entities.LendingHistory.filter({ book_id: lr.book_id }, "-created_date", 500) : [];
    if (!["pending", "approved"].includes(lr.status) || !stillWaiting(lr, loans)) {
      return Response.json({ error: "This request has already been handled." }, { status: 409 });
    }
    await entities.LendingRequest.update(request_id, { status: "cancelled", handover: null });
    await deletePhotos(admin.storage.from(BUCKET), [lr.handover?.photo]).catch((e) => console.error("cancel photo", e?.message));
    if (depositsEnabled()) {
      const deposit = await depositForRequest(entities, request_id);
      if (deposit) await entities.Deposit.update(deposit.id, { status: "cancelled" });
    }
    await tellLender(api, lr, user).catch((e) => console.error("cancelled request", e?.message));
    return Response.json({ status: "cancelled" });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
async function tellLender(api, lr, user) {
  const { entities } = api.asServiceRole;
  if (!lr.owner_email) return;
  const title = lr.book_title || "the book";
  const name = personName(lr.requester_name, lr.requester_email);
  const leftOut = lr.handover?.how === "pickup";
  const lenders = lr.status === "pending" ? await household(entities, lr.owner_email) : [normEmail(lr.owner_email)];
  for (const to of lenders) {
    await entities.Notification.create({
      recipient_email: to,
      type: "borrow_cancelled",
      read: false,
      book_id: lr.book_id,
      book_title: title,
      title: "Borrow request cancelled",
      message: `${name} no longer needs "${title}", so their borrow request is closed.${leftOut ? " If you already left it out for them, you can take it back." : ""}`
    }).catch((e) => console.error("cancelled notification", e?.message));
    const alerted = await sendAlert(api, to, leftOut ? "pickup_cancelled" : "request_cancelled", [name, title], { key: `request_cancelled:${lr.id}${to === lenders[0] ? "" : ":partner"}` });
    await email(api, { to, sender: user.email, name, title, leftOut, alerted }).catch((e) => console.error("cancelled email", e?.message));
  }
}
async function email(api, { to, sender, name, title, leftOut, alerted }) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey || !await alsoEmail(api, to, alerted)) return;
  const [person] = await api.asServiceRole.entities.User.filter({ email: to }, null, 1);
  const { t, subjectLine, renderEmail, greeting } = emailKit(await emailLang(api, to, sender));
  const heading = t('{name} cancelled their request for "{title}"', { name, title });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Shelf <hello@shelf.is>",
      to: [to],
      subject: subjectLine(heading),
      html: renderEmail({
        eyebrow: t("Request cancelled"),
        heading,
        bodyHtml: greeting(person?.full_name) + paragraph(t("{name} no longer needs {title}, so it stays with you.", { name: strong(name), title: strong(title) })) + (leftOut ? paragraph(t("If you already left it out for them, you can take it back.")) : ""),
        cta: { label: t("Go to my Lending page"), url: `${APP_URL}/dashboard?tab=lending` },
        footerNote: channelNote(t, alerted)
      })
    })
  });
  if (!res.ok) throw new Error(`Resend error: ${res.status}`);
}
export {
  stdin_default as default
};
