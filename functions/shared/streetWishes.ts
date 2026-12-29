// "Tell me when someone has Dune", and Dune is left at a street bookcase (stickers.ts): whoever
// asked Dewey for that book hears where it is. At once, or from the daily wishes job when that was
// at night or on Shabbat. The wish stays, because someone else may take the book first.
import { isOnShelf } from "../../server/agent/conversation.js";
import { bookcaseName, bookcasePlace, metersBetween } from "../../src/lib/bookcases.js";
import { ownPlace } from "./area.ts";
import { findBookcase } from "./bookcases.ts";
import { esc, paragraph } from "./emailLayout.ts";
import { emailKit, emailLang } from "./emailLanguage.ts";
import { appendUnsubscribeLink } from "./emailUnsubscribe.ts";
import { waiting } from "./inviteOnly.ts";
import { minutesIn, zoneOf } from "./nudges.ts";
import { onShabbat } from "./shabbat.ts";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.ts";

const DAY = 24 * 60 * 60 * 1000;
const FAR = 30000; // meters: farther than anyone goes for a book that may be gone
const AGAIN = 7 * DAY; // at most one of these a week for each wish
const FRESH = 2 * DAY; // the daily job looks this far back

const asleep = (user, now) => { const m = minutesIn(zoneOf(user), now); return m < 8 * 60 || m >= 22 * 60; };

// sticker: a row of book_stickers with its title. place: the bookcase it was left at. Never throws.
export async function tellWishers(api, sticker, place, now = new Date()) {
  let told = 0;
  if (!sticker?.title || !place) return told;
  try {
    const { entities } = api.asServiceRole;
    const book = { title: sticker.title, author: sticker.author || "", isbn: sticker.isbn || "" };
    const wishes = (await entities.BookWish.filter({ found_at: null }, "created_date", 5000))
      .filter((w) => isOnShelf({ title: w.title, author: w.author || "", isbn: "" }, [book]))
      .filter((w) => !w.street_at || now.getTime() - new Date(w.street_at).getTime() > AGAIN);
    for (const wish of wishes) {
      try {
        if (await tell(api, wish, book, sticker, place, now)) told++;
      } catch (e) {
        console.error("street wish", e.message);
      }
    }
  } catch (e) {
    console.error("street wishes", e.message);
  }
  return told;
}

async function tell(api, wish, book, sticker, place, now) {
  const { entities } = api.asServiceRole;
  const [user] = await entities.User.filter({ email: wish.user_email }, null, 1);
  if (!user || user.disabled || waiting(user) || user.agent_state?.underage) return false;
  const home = ownPlace(await entities.Library.filter({ owner_email: user.email }));
  if (home && metersBetween(home, place) > FAR) return false;
  if (asleep(user, now) || await onShabbat(entities, user.email, now)) return false; // the daily job, then

  const url = `${(Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "")}/bookcases/${place.id}`;
  const where = (lang) => [bookcaseName(place, lang), bookcasePlace(place, lang)].filter(Boolean).join(", ") || url;
  const alerted = await sendAlert(api, user.email, "street_wish", (lang) => [book.title, where(lang), url], { key: `street_wish:${wish.id}:${sticker.id}:${now.toISOString().slice(0, 10)}` });
  let emailed = false;
  if (await alsoEmail(api, user.email, alerted)) {
    const lang = await emailLang(api, user.email);
    const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(lang);
    const html = appendUnsubscribeLink(renderEmail({
      preheader: t("Someone left \"{title}\" at a street bookcase.", { title: book.title }),
      heading: t("The book you wanted turned up"),
      bodyHtml:
        greeting(user.full_name) +
        paragraph(t("You asked Dewey to look out for this book, and someone just left a copy at a street bookcase. It's free, but someone else may get there first.")) +
        bookCard({ title: book.title, author: book.author, cover: sticker.cover_image }) +
        paragraph(t("Where it is: {place}", { place: esc(where(lang)) })),
      cta: { label: t("Show it on the map"), url },
      footerNote: channelNote(t, alerted),
    }), user.email);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
      body: JSON.stringify({ from: "Shelf <hello@shelf.is>", to: user.email, subject: subjectLine(t("Someone left \"{title}\" at a street bookcase.", { title: book.title }).replace(/[.。।]$/, "")), html }),
    });
    if (!res.ok) throw new Error(`Resend error: ${res.status}`);
    emailed = true;
  }
  if (!alerted && !emailed) return false;
  await entities.BookWish.update(wish.id, { street_at: now.toISOString() });
  return alerted !== "already" || emailed;
}

// Books left in the last two days and still there, for people who couldn't be told at the time.
export async function tellAgain(api, now = new Date()) {
  const { entities } = api.asServiceRole;
  const events = (await entities.StickerEvent.list("-created_date", 1000)).filter((e) => e.kind !== "named" && now.getTime() - new Date(e.created_date).getTime() < FRESH);
  const latest = new Map();
  for (const e of events) if (!latest.has(e.sticker_id)) latest.set(e.sticker_id, e);
  let told = 0;
  for (const e of latest.values()) {
    if (e.kind !== "left") continue;
    const [sticker] = await entities.BookSticker.filter({ id: e.sticker_id }, null, 1);
    told += await tellWishers(api, sticker, await findBookcase(api, e.bookcase_id), now);
  }
  return told;
}
