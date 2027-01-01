// Ends borrow requests their lender never answered (rules: borrowRequests.ts). The lender was warned
// the day before, so they only get a line on the website. Each borrower hears once, about all of theirs.
import { newBooksList } from "../../server/agent/newBooks.js";
import { closeRequest } from "./closeRequest.ts";
import { paragraph, strong } from "./emailLayout.ts";
import { normEmail, personName } from "./groups.ts";
import { email } from "./pickupNotices.ts";
import { sendAlert } from "./whatsappAlerts.ts";

const APP_URL = Deno.env.get("APP_URL") || "https://shelf.is";

// requests: all from the same borrower. owner_name is only initials for a reader nearby.
export async function closeUnanswered(api, photos, requests) {
  const { entities } = api.asServiceRole;
  for (const r of requests) await closeRequest(entities, photos, r, { unanswered: new Date().toISOString() });
  const note = (to, r, message) => entities.Notification.create({
    recipient_email: normEmail(to), type: "borrow_cancelled", read: false, book_id: r.book_id, book_title: r.book_title, title: "Borrow request cancelled", message,
  }).catch((e) => console.error("unanswered notification", e?.message));
  for (const r of requests) {
    const title = r.book_title || "the book";
    await note(r.requester_email, r, `We didn't get an answer about "${title}", so your request was cancelled. You can ask for it again any time.`);
    if (r.owner_email) await note(r.owner_email, r, `The request from ${personName(r.requester_name, r.requester_email)} for "${title}" was cancelled, because it wasn't answered.`);
  }

  const [first] = requests;
  const books = requests.map((r) => ({ title: r.book_title || "the book", owner: r.owner_name || "The owner" }));
  const one = books.length === 1;
  const alerted = await sendAlert(api, first.requester_email, one ? "request_unanswered" : "requests_unanswered",
    one ? [books[0].owner, books[0].title] : (lang) => [newBooksList(books, lang)], { key: `request_unanswered:${first.id}` });
  await email(api, { to: first.requester_email, alerted, name: first.requester_name, sender: "", write: (t) => ({
    heading: one ? t("Your request for \"{title}\" was cancelled", { title: books[0].title }) : t("Your borrow requests were cancelled"),
    body: books.map((b) => paragraph(t("We didn't get an answer from {name} about {title}, so your request was cancelled.", { name: strong(b.owner === "The owner" ? t("The owner") : b.owner), title: strong(b.title) }))).join("")
      + paragraph(t("You can ask again any time, or look for another book in Browse.")),
    cta: { label: t("Browse more books"), url: `${APP_URL}/dashboard?tab=browse` },
  }) }).catch((e) => console.error("unanswered email", e?.message));
}
