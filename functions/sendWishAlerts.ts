import { createClientFromRequest } from '../server/client.js';
import { isOnShelf } from '../server/agent/conversation.js';
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { availableBooks } from "./shared/invites.ts";
import { alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";
import { onShabbat } from "./shared/shabbat.ts";
import { tellAgain } from "./shared/streetWishes.ts";

// Once a day: tells people when a friend or group has a book they asked Dewey to look out
// for (server/agent/wishes.js). Each wish is told once; found_at says it's done. A book starred on
// the website (functions/wantToRead.ts) is looked out for again whenever no copy is free, so its
// owner's yes to someone else means one message when it's back. What someone borrows leaves the list.
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { Book, BookWish, User, Waitlist } = api.asServiceRole.entities;
    const byPerson = new Map();
    for (const w of await BookWish.list('created_date', 5000)) {
      byPerson.set(w.user_email, [...(byPerson.get(w.user_email) || []), w]);
    }

    const waiting = [...byPerson.values()].flat().filter((w) => !w.found_at).length;
    let told = 0;
    for (const [email, wishes] of byPerson) {
      try {
        const [user] = await User.filter({ email }, null, 1);
        if (!user || user.disabled) continue;
        if (await onShabbat(api.asServiceRole.entities, email)) continue; // tomorrow, then
        const { books } = await availableBooks(api.asServiceRole.entities, user);
        const borrowed = await Book.filter({ borrower_email: email, status: 'checked_out' });
        for (const wish of wishes) {
          if (isOnShelf(wish, borrowed)) { await BookWish.delete(wish.id); continue; }
          const book = books.find((b) => isOnShelf(wish, [b]));
          if (wish.found_at) {
            if (wish.starred && !book) await BookWish.update(wish.id, { found_at: null });
            continue;
          }
          if (!book) continue;
          // Whoever is on the book's waitlist already hears about it from there.
          if (wish.starred && (await Waitlist.filter({ book_id: book.book_id, email }, null, 1)).length) {
            await BookWish.update(wish.id, { found_at: new Date().toISOString() });
          } else if (await tell(api, user, wish, book)) told++;
        }
      } catch (e) {
        console.error('wish alerts', e.message);
      }
    }
    const street = await tellAgain(api).catch((e) => { console.error('street wishes', e.message); return 0; });
    return Response.json({ told, street, waiting });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});

async function tell(api, user, wish, book) {
  // The button on the message reads the book from here.
  await api.asServiceRole.entities.BookWish.update(wish.id, { book_id: book.book_id });
  const alerted = await sendAlert(api, user.email, 'wish_found', [book.title, book.owner, wish.id], { key: `wish_found:${wish.id}:${book.book_id}${wish.starred ? `:${new Date().toISOString().slice(0, 10)}` : ''}` });
  // So that a plain "yes" works too, unless they're in the middle of something else.
  const state = user.agent_state || {};
  if (alerted === true && !state.offer && !state.task && !state.pending?.length) {
    const { cover: _cover, ...option } = book;
    await api.asServiceRole.entities.User.update(user.id, { agent_state: { ...state, offer: { kind: 'borrow', options: [option] } } });
  }
  let emailed = false;
  if (await alsoEmail(api, user.email, alerted)) {
    const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, user.email));
    const vars = { title: book.title, name: book.owner };
    const html = appendUnsubscribeLink(renderEmail({
      preheader: t("{name} has \"{title}\" to lend.", vars),
      heading: t("Good news: it’s available"),
      bodyHtml:
        greeting(user.full_name) +
        paragraph(t("You asked Dewey to look out for this book, and someone you know has it to lend.")) +
        bookCard({ title: book.title, author: book.author, cover: book.cover }),
      cta: { label: t("Request this book"), url: `${appUrl}/book/${book.book_id}` },
      footerNote: channelNote(t, alerted),
    }), user.email);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
      body: JSON.stringify({ from: "Shelf <hello@shelf.is>", to: user.email, subject: subjectLine(t("{name} has \"{title}\" to lend.", vars).replace(/[.。।]$/, "")), html }),
    });
    if (!res.ok) throw new Error(`Resend error: ${res.status}`);
    emailed = true;
  }
  if (!alerted && !emailed) return false; // tomorrow, then
  await api.asServiceRole.entities.BookWish.update(wish.id, { found_at: new Date().toISOString() });
  return true;
}
