// What people hear when a book isn't picked up (rules: pickupLimit.ts). Never where it is.
import { closeRequest } from "./closeRequest.ts";
import { paragraph, strong } from "./emailLayout.ts";
import { emailKit, emailLang } from "./emailLanguage.ts";
import { appendUnsubscribeLink, shouldSkipEmail } from "./emailUnsubscribe.ts";
import { normEmail, personName } from "./groups.ts";
import { expectAnswer } from "./handoverChecks.ts";
import { PICKUP_DAYS, daysLeftOut } from "./pickupLimit.ts";
import { alsoEmail, channelNote, hasInbox, sendAlert } from "./whatsappAlerts.ts";

const APP_URL = Deno.env.get("APP_URL") || "https://shelf.is";
const page = (tab) => `${APP_URL}/dashboard?tab=${tab}`;

// "Your request will be cancelled tomorrow unless you answer." Returns whether it went out.
export async function warnBorrower(api, lr) {
  const { LendingRequest, Notification, User } = api.asServiceRole.entities;
  const [to, title, lender] = [normEmail(lr.requester_email), lr.book_title || "the book", lr.owner_name || "The owner"];
  const alerted = await sendAlert(api, to, "pickup_last_call", [lender, title, lr.id], { key: `pickup_last_call:${lr.id}:${lr.handover.photo_at || lr.handover.at}` });
  const emailed = !alerted && await email(api, { to, alerted, name: lr.requester_name, sender: lr.owner_email, write: (t) => {
    const v = { title: strong(title), name: strong(lender === "The owner" ? t("The owner") : lender) };
    return {
      heading: t("Do you still want \"{title}\"?", { title }),
      body: paragraph(t("{title} from {name} is ready for you, and you haven't picked it up yet. If we don't hear from you by tomorrow, your request will be cancelled.", v))
        + paragraph(t("Still want it? Say so on your Lending page, and it stays reserved for you for three more days.")),
      cta: { label: t("Go to my Lending page"), url: page("lending") },
    };
  } }).catch((e) => console.error("pickup warning email", e?.message));
  if (!alerted && !emailed) return false;
  const now = new Date().toISOString();
  const { handover_checks } = await LendingRequest.get(lr.id);
  await LendingRequest.update(lr.id, { handover_checks: { ...handover_checks, borrower: handover_checks?.borrower || now, reminded: now, warned: now } });
  await Notification.create({
    recipient_email: to, type: "handover", read: false, book_id: lr.book_id, book_title: title,
    title: "Do you still want this book?", message: `"${title}" from ${lender} is ready for you. If we don't hear from you by tomorrow, your request will be cancelled.`,
  }).catch((e) => console.error("pickup notification", e?.message));
  const [person] = await User.filter({ email: to }, null, 1);
  if (alerted === true && person) await expectAnswer(api, person, { step: "last_call", id: lr.id, role: "borrower", title, who: lender, at: Date.now() });
  return true;
}

// Cancels it, and tells both of them why. The borrower also hears how to ask again.
export async function cancelPickup(api, photos, lr) {
  const { entities } = api.asServiceRole;
  const [title, lender, borrower] = [lr.book_title || "the book", lr.owner_name || "The owner", personName(lr.requester_name, lr.requester_email)];
  const days = Math.max(PICKUP_DAYS, daysLeftOut(lr));
  await closeRequest(entities, photos, lr, { not_picked_up: new Date().toISOString() });
  const tell = async (to, kind, name, notice, write) => {
    await entities.Notification.create({ recipient_email: normEmail(to), type: "borrow_cancelled", read: false, book_id: lr.book_id, book_title: title, title: "Borrow request cancelled", message: notice })
      .catch((e) => console.error("pickup notification", e?.message));
    const alerted = await sendAlert(api, to, kind, [name, title, String(days), lr.id], { key: `${kind}:${lr.id}` });
    await email(api, { to, alerted, name: kind === "pickup_expired" ? lr.requester_name : lr.owner_name, sender: "", write }).catch((e) => console.error("pickup cancelled email", e?.message));
  };
  await tell(lr.requester_email, "pickup_expired", lender,
    `Your request for "${title}" was cancelled, because it wasn't picked up for ${days} days. You can ask for it again any time.`, (t) => ({
      heading: t("Your request for \"{title}\" was cancelled", { title }),
      body: paragraph(t("{title} from {name} waited {days} days to be picked up and we didn't hear from you, so we cancelled your request.", { title: strong(title), name: strong(lender === "The owner" ? t("The owner") : lender), days }))
        + paragraph(t("Still want to read it? Find it in Browse and ask for it again. If you already have it, tell the owner.")),
      cta: { label: t("Browse more books"), url: page("browse") },
    }));
  if (lr.owner_email) await tell(lr.owner_email, "pickup_not_collected", borrower,
    `${borrower} didn't pick up "${title}" for ${days} days, so their request was cancelled. You can take the book back in, and others can borrow it again.`, (t) => ({
      heading: t("{name} didn't pick up \"{title}\"", { name: borrower, title }),
      body: paragraph(t("{title} waited {days} days for {name}, so we cancelled their request. You can take the book back in, and others can borrow it again.", { title: strong(title), name: strong(borrower), days })),
      cta: { label: t("Go to my Lending page"), url: page("lending") },
    }));
}

// write(t) -> { heading, body, cta }. Also used by unansweredNotices.ts.
export async function email(api, { to, sender, name, alerted, write }) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !hasInbox(to) || !(await alsoEmail(api, to, alerted)) || await shouldSkipEmail(api, to, "transactional")) return false;
  const { t, subjectLine, renderEmail, greeting } = emailKit(await emailLang(api, to, sender));
  const { heading, body, cta } = write(t);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Shelf <hello@shelf.is>", to: [to], subject: subjectLine(heading), html: appendUnsubscribeLink(renderEmail({ heading, bodyHtml: greeting(name) + body, cta, footerNote: channelNote(t, alerted) }), to) }),
  });
  if (!res.ok) throw new Error(`Resend error: ${res.status}`);
  return true;
}
