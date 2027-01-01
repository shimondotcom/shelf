// Generated from functions/sendRequestReminders.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { newBooksList } from "../agent/newBooks.js";
import { appendUnsubscribeLink, shouldSkipEmail } from "../shared/emailUnsubscribe.js";
import { esc, paragraph } from "../shared/emailLayout.js";
import { emailKit, userLang } from "../shared/emailLanguage.js";
import { alsoEmail, channelNote, connectButton, sendAlert } from "../shared/whatsappAlerts.js";
import { textDewey } from "../shared/requestAnswers.js";
import { depositsEnabled, howKnown } from "../shared/deposits.js";
import { normEmail, personName } from "../shared/groups.js";
import { waiting } from "../shared/inviteOnly.js";
import { allPartners, withPartners } from "../shared/household.js";
import { endsToday, messagesDue, triedNow } from "../shared/borrowRequests.js";
import { closeUnanswered } from "../shared/unansweredNotices.js";
import { onShabbat } from "../shared/shabbat.js";
import { sweepReports } from "../shared/bookcaseReports.js";
import { forgetOldPlans } from "../shared/handover.js";
import { forgetOldFinds } from "../shared/homeStickers.js";
import { BUCKET } from "../shared/handoverPhoto.js";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { Book, LendingRequest, User } = api.asServiceRole.entities;
    const { request_id = null } = await req.json().catch(() => ({}));
    if (request_id) return Response.json({ reminded: await remindOne(api, request_id) ? 1 : 0 });
    const now = /* @__PURE__ */ new Date();
    let pending = await LendingRequest.filter({ status: "pending" }, "created_date", 5e3);
    const ids = [...new Set(pending.map((r) => r.book_id).filter(Boolean))];
    const books = new Map((ids.length ? await Book.filter({ id: { $in: ids } }, null, 5e3) : []).map((b) => [b.id, b]));
    const partners = await allPartners(api.asServiceRole.entities);
    const lendersOf = (r) => withPartners(partners, [r.owner_email || books.get(r.book_id)?.owner_email].filter(Boolean)).sort();
    const closed = await closeOld(api, pending.filter((r) => endsToday(r, now) && books.get(r.book_id)?.status === "available"), lendersOf, now);
    pending = pending.filter((r) => !closed.has(r.id));
    let reminded = 0;
    let warned = 0;
    for (const [shelf, { last, requests }] of messagesDue(pending.map((r) => ({ ...r, owner_email: lendersOf(r)[0] })), (id) => books.get(id), now)) {
      try {
        let told = 0;
        let resting = false;
        for (const email of withPartners(partners, [shelf])) {
          const [user] = await User.filter({ email }, null, 1);
          if (!user || user.disabled || waiting(user)) continue;
          if (await onShabbat(api.asServiceRole.entities, email)) {
            resting = true;
            continue;
          }
          if (await remind(api, user, requests, books, { last })) told++;
        }
        if (!told) {
          if (last && !resting) for (const r of requests) await LendingRequest.update(r.id, { warn_tried: triedNow(r, now) });
          continue;
        }
        if (last) warned++;
        else reminded++;
        for (const r of requests) {
          await LendingRequest.update(r.id, last ? { warned_at: now.toISOString() } : { reminders: (r.reminders || 0) + 1, reminded_at: now.toISOString() });
        }
      } catch (e) {
        console.error("request reminder", e.message);
      }
    }
    await forgetOldPlans(api.asServiceRole.entities, Date.now(), admin.storage.from(BUCKET)).catch((e) => console.error("old handover plans", e.message));
    await forgetOldFinds(api.asServiceRole.entities).catch((e) => console.error("old sticker finds", e.message));
    await sweepReports(api.asServiceRole.entities, admin.storage).catch((e) => console.error("old bookcase photos", e.message));
    return Response.json({ reminded, warned, cancelled: closed.size, pending: pending.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
async function closeOld(api, requests, lendersOf, now) {
  const { entities } = api.asServiceRole;
  const closed = /* @__PURE__ */ new Set();
  const byBorrower = /* @__PURE__ */ new Map();
  for (const r of requests) byBorrower.set(normEmail(r.requester_email), [...byBorrower.get(normEmail(r.requester_email)) || [], r]);
  for (const [borrower, theirs] of byBorrower) {
    try {
      if (await onShabbat(entities, borrower, now)) continue;
      const ending = [];
      for (const r of theirs) {
        if ((await Promise.all(lendersOf(r).map((e) => onShabbat(entities, e, now)))).some(Boolean)) continue;
        const fresh = await entities.LendingRequest.get(r.id);
        if (endsToday(fresh, now)) ending.push(fresh);
      }
      if (!ending.length) continue;
      await closeUnanswered(api, admin.storage.from(BUCKET), ending);
      ending.forEach((r) => closed.add(r.id));
    } catch (e) {
      console.error("unanswered request", e.message);
    }
  }
  return closed;
}
async function remindOne(api, id) {
  const { Book, LendingRequest, User } = api.asServiceRole.entities;
  const [request] = await LendingRequest.filter({ id, status: "pending" }, null, 1);
  const [book] = request ? await Book.filter({ id: request.book_id, status: "available" }, null, 1) : [];
  const [user] = book ? await User.filter({ email: request.owner_email || book.owner_email }, null, 1) : [];
  if (!user || user.disabled || waiting(user) || await onShabbat(api.asServiceRole.entities, user.email)) return false;
  if (!await remind(api, user, [request], /* @__PURE__ */ new Map([[book.id, book]]), { byEmail: false })) return false;
  await LendingRequest.update(id, { reminders: (request.reminders || 0) + 1, reminded_at: (/* @__PURE__ */ new Date()).toISOString() });
  return true;
}
async function remind(api, user, requests, books, { byEmail = true, last = false } = {}) {
  const [first] = requests;
  const titleOf = (r) => r.book_title || books.get(r.book_id).title;
  const nameOf = (r, t2 = void 0) => personName(r.requester_name, r.requester_email, t2);
  const buttons = requests.length === 1 && !(depositsEnabled() && await howKnown(api.asServiceRole.entities, user.email, first.requester_email) === "stranger");
  const alerted = await sendAlert(
    api,
    user.email,
    `${buttons ? "request" : "requests"}_${last ? "last_call" : "reminder"}`,
    buttons ? [nameOf(first), titleOf(first), first.id] : (lang) => [newBooksList(requests.map((r) => ({ title: titleOf(r), owner: nameOf(r) })), lang), `${appUrl}/dashboard?tab=lending`],
    { key: `request_${last ? "last_call" : "reminder"}:${first.id}:${user.id}:${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}` }
  );
  if (!byEmail) return alerted === true;
  if (!await alsoEmail(api, user.email, alerted) || await shouldSkipEmail(api, user.email, "transactional")) return !!alerted;
  const kit = emailKit(userLang(user));
  const { t, tn, subjectLine } = kit;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
    body: JSON.stringify({
      from: "Shelf <hello@shelf.is>",
      to: user.email,
      subject: subjectLine(last ? endingTomorrow(tn, requests.length) : requests.length === 1 ? t('Reminder: {borrowerName} wants to borrow "{bookTitle}"', { borrowerName: nameOf(first, t), bookTitle: titleOf(first) }) : tn(requests.length, "A borrow request is waiting for you", "{count} borrow requests are waiting for you")),
      html: appendUnsubscribeLink(buildEmail({
        name: user.full_name,
        items: requests.map((r) => ({ title: titleOf(r), author: books.get(r.book_id).author, cover: books.get(r.book_id).cover_image, borrower: nameOf(r, t), asked: r.created_date })),
        kit,
        last,
        byText: await textDewey(api, user.email, t, first.requester_name),
        whatsApp: await connectButton(api, user.email, t, "/dashboard?tab=lending"),
        footerNote: channelNote(t, alerted)
      }), user.email)
    })
  });
  if (!res.ok) {
    console.error("request reminder email", res.status);
    return !!alerted;
  }
  return true;
}
const endingTomorrow = (tn, count) => tn(count, "A borrow request will be cancelled tomorrow", "{count} borrow requests will be cancelled tomorrow");
function buildEmail({ name, items, kit, last = false, whatsApp = null, byText = "", footerNote = "" }) {
  const { t, tn, formatDate, renderEmail, greeting, bookCard } = kit;
  const heading = last ? endingTomorrow(tn, items.length) : tn(items.length, "A borrow request is waiting for you", "{count} borrow requests are waiting for you");
  const answer = t("A yes or no is all it takes. If you can't lend a book right now, that's fine: just decline.");
  return renderEmail({
    preheader: answer,
    heading,
    bodyHtml: greeting(name) + (last ? paragraph(t("If we don't hear from you by tomorrow, we'll cancel and let whoever asked know.")) : "") + paragraph(answer) + items.map((b) => bookCard({
      title: b.title,
      author: b.author,
      cover: b.cover,
      metaHtml: [t("Asked by <strong>{name}</strong> on {date}", { name: esc(b.borrower), date: esc(formatDate(b.asked, { month: "long", day: "numeric" })) })]
    })).join("") + byText,
    cta: { label: t("Approve or decline"), url: `${appUrl}/dashboard?tab=lending` },
    secondaryCta: whatsApp,
    footerNote
  });
}
export {
  buildEmail,
  stdin_default as default
};
