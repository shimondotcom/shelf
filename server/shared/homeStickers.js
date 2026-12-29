import { findOnShelf } from "../agent/conversation.js";
import { emailKit, emailLang } from "./emailLanguage.js";
import { paragraph } from "./emailLayout.js";
import { normEmail, publicName } from "./groups.js";
import { stillWaiting } from "./handover.js";
import { household, runsBook, shelfBooks } from "./household.js";
import { findSticker, StickerError } from "./stickers.js";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.js";
const DAY = 24 * 60 * 60 * 1e3;
const MAX_FINDS = 5;
const KEEP_FINDS = 30;
const hidden = (book) => book.only_me === true || book.only_me === "true";
const firstName = (name) => publicName(name, "").split(/\s+/)[0] || "";
const text = (value, max) => String(value || "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
const fresh = (f, days, now = Date.now()) => now - new Date(f.created_date).getTime() < days * DAY;
const same = (a, b) => !!a && normEmail(a) === normEmail(b);
const bookOf = async (entities, sticker) => sticker.book_id ? (await entities.Book.filter({ id: sticker.book_id }, null, 1))[0] || null : null;
const findsOf = async (entities, sticker) => (await entities.StickerFind.filter({ sticker_id: sticker.id }, "-created_date", 100)).filter((f) => fresh(f, KEEP_FINDS));
const forget = async (entities, sticker) => {
  for (const f of await entities.StickerFind.filter({ sticker_id: sticker.id }, null, 500)) await entities.StickerFind.delete(f.id);
};
async function inHand(entities, code, book) {
  const sticker = code ? await findSticker(entities, code) : null;
  return sticker?.kind === "home" && !!book && sticker.book_id === book.id;
}
async function askedFor(entities, user, book) {
  const [request] = await entities.LendingRequest.filter({ book_id: book.id, requester_email: user.email, status: { $in: ["pending", "approved"] } }, "-created_date", 1);
  if (request?.status !== "approved") return request || null;
  return stillWaiting(request, await entities.LendingHistory.filter({ book_id: book.id }, "-created_date", 100)) ? request : null;
}
async function homeView(entities, sticker, user = null) {
  const book = await bookOf(entities, sticker);
  if (!book) return { code: sticker.code, home: true, role: "new" };
  const [owner] = await entities.User.filter({ email: normEmail(book.owner_email) }, null, 1);
  const name = firstName(owner?.full_name || book.owner_name);
  const shown = { title: book.title, author: book.author || "", cover_image: book.cover_image || "" };
  const base = { code: sticker.code, home: true, name };
  const out = book.status === "checked_out";
  if (user && await runsBook(entities, user, book)) {
    const finds = (await findsOf(entities, sticker)).map((f) => ({ id: f.id, place: f.place, message: f.message || "", contact: f.contact || "", status: f.status, day: String(f.created_date).slice(0, 10) }));
    return { ...base, role: "owner", book: shown, book_id: book.id, out, borrower: out ? publicName(book.borrower_name, "") : "", finds };
  }
  if (user && out && same(book.borrower_email, user.email)) return { ...base, role: "borrower", book: shown, book_id: book.id, due_date: book.due_date || null };
  const asked = user && book.status === "available" ? await askedFor(entities, user, book) : null;
  return {
    ...base,
    role: "visitor",
    book: hidden(book) ? null : shown,
    // Neither says why not: that somebody has it is between them and the owner.
    can_borrow: book.status === "available",
    asked: !!asked?.in_hand,
    // Only once the owner said so, and for as long as what was found is kept.
    wanted: (await findsOf(entities, sticker)).some((f) => f.status === "keep")
  };
}
async function claim(api, sticker, user, { title, author, isbn, cover_image }) {
  const { entities } = api.asServiceRole;
  const now = await bookOf(entities, sticker);
  if (now && !await runsBook(entities, user, now)) throw new StickerError("This sticker is already in somebody's book.", 409);
  const wanted = { title: text(title, 200), author: text(author, 200), isbn: String(isbn || "").replace(/[^0-9Xx]/g, "").toUpperCase() };
  if (wanted.title.length < 2) throw new StickerError("What's the title of the book?");
  const shelf = await shelfBooks(entities, user);
  let book = findOnShelf(wanted, shelf);
  const added = !book;
  if (added) {
    const cover = /^https:\/\//.test(cover_image || "") ? cover_image : "";
    ({ book } = (await api.functions.invoke("createBook", { bookData: { ...wanted, cover_image: cover, status: "available" }, allowDuplicate: true })).data);
  }
  for (const s of await entities.BookSticker.filter({ book_id: book.id }, null, 10)) if (s.id !== sticker.id) await entities.BookSticker.update(s.id, { book_id: null });
  if (sticker.book_id !== book.id) await forget(entities, sticker);
  await entities.BookSticker.update(sticker.id, { book_id: book.id });
  return added;
}
async function release(entities, sticker) {
  await forget(entities, sticker);
  await entities.BookSticker.update(sticker.id, { book_id: null });
}
async function borrow(api, sticker, user, dueDate) {
  const { entities } = api.asServiceRole;
  const book = await bookOf(entities, sticker);
  if (!book) throw new StickerError("This sticker isn't in a book yet.", 404);
  const asked = await askedFor(entities, user, book);
  if (asked?.status === "approved") return void await api.functions.invoke("respondLendingRequest", { request_id: asked.id, action: "handover" });
  if (asked) return void await entities.LendingRequest.update(asked.id, { in_hand: true });
  await api.functions.invoke("requestBook", { book_id: book.id, sticker_code: sticker.code, borrower_name: user.full_name || "", due_date: /^\d{4}-\d\d-\d\d$/.test(dueDate || "") ? dueDate : null });
}
async function found(api, sticker, { place, message, contact }) {
  const { entities } = api.asServiceRole;
  const book = await bookOf(entities, sticker);
  if (!book) throw new StickerError("This sticker isn't in a book yet.", 404);
  const onShelf = place === "shelf";
  const words = { message: onShelf ? "" : text(message, 500), contact: onShelf ? "" : text(contact, 150) };
  if (!onShelf && words.message.length < 2 && words.contact.length < 2) throw new StickerError("Please write a message first.");
  const before = await findsOf(entities, sticker);
  if (onShelf && before.some((f) => f.place === "shelf")) return;
  if (before.filter((f) => fresh(f, 1)).length >= MAX_FINDS) throw new StickerError("This book has had a busy day. Try again tomorrow.", 429);
  const find = await entities.StickerFind.create({ sticker_id: sticker.id, owner_email: normEmail(book.owner_email), place: onShelf ? "shelf" : "else", ...words, status: "open", created_by: "", created_by_id: "" });
  const owners = hidden(book) ? [normEmail(book.owner_email)] : await household(entities, book.owner_email);
  for (const email of owners) await tell(api, email, book, sticker, find).catch((e) => console.error("sticker find", e.message));
}
async function tell(api, email, book, sticker, find) {
  const { entities } = api.asServiceRole;
  const onShelf = find.place === "shelf";
  const url = `${(Deno.env.get("APP_URL") || "https://shelf.is").replace(/\/+$/, "")}/b/${sticker.code}`;
  await entities.Notification.create({
    recipient_email: email,
    type: "book_found",
    sticker_code: sticker.code,
    book_id: book.id,
    book_title: book.title,
    read: false,
    title: onShelf ? "Did you give this book away?" : "Someone found your book",
    message: onShelf ? `Someone says "${book.title}" was on a public bookshelf.` : `They left you a message about "${book.title}".`
  });
  const alerted = await sendAlert(api, email, onShelf ? "book_on_shelf" : "book_found", [book.title, onShelf ? find.id : url], { key: `book_found:${find.id}:${email}` });
  if (!await alsoEmail(api, email, alerted)) return;
  const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, email));
  const [user] = await entities.User.filter({ email }, null, 1);
  const heading = onShelf ? t("Did you give this book away?") : t("Someone found your book");
  const html = renderEmail({
    preheader: heading,
    heading,
    bodyHtml: greeting(user?.full_name) + paragraph(onShelf ? t("Someone scanned the sticker in this book and says it was on a public bookshelf. If you gave it away, say so and it becomes a free book. If you didn't, whoever has it will see that you want it back.") : t("Someone scanned the sticker in this book and left you a message. They can't see your phone number or email.")) + bookCard({ title: book.title, author: book.author, cover: book.cover_image }),
    cta: { label: onShelf ? t("Answer") : t("Read the message"), url },
    footerNote: channelNote(t, alerted)
  });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
    body: JSON.stringify({ from: "Shelf <hello@shelf.is>", to: email, subject: subjectLine(`${heading} (${book.title})`), html })
  });
  if (!res.ok) throw new Error(`Resend error: ${res.status}`);
}
async function answer(api, user, findId, free) {
  const { entities } = api.asServiceRole;
  const find = findId ? await entities.StickerFind.get(String(findId)).catch(() => null) : null;
  const sticker = find ? (await entities.BookSticker.filter({ id: find.sticker_id }, null, 1))[0] : null;
  const book = sticker ? await bookOf(entities, sticker) : null;
  if (!book || !await runsBook(entities, user, book)) throw new StickerError("This book isn't on your shelf anymore.", 404);
  if (free) await giveAway(api, sticker, user);
  else await entities.StickerFind.update(find.id, { status: "keep" });
  return book.title;
}
async function giveAway(api, sticker, user) {
  const { entities } = api.asServiceRole;
  const book = await bookOf(entities, sticker);
  if (!book || !await runsBook(entities, user, book)) throw new StickerError("This book isn't on your shelf anymore.", 404);
  if (book.status === "checked_out") throw new StickerError("This book is lent out. Mark it as returned first.", 409);
  const cover_image = /^https:\/\//.test(book.cover_image || "") && !/\/storage\/v1\//.test(book.cover_image) ? book.cover_image : "";
  const { waiting = [] } = (await api.functions.invoke("deleteBook", { book_id: book.id, check: true })).data;
  const { deleted } = (await api.functions.invoke("deleteBook", { book_id: book.id, requests: waiting.map((r) => r.id) })).data;
  if (!deleted) throw new StickerError("Something went wrong. Please try again.", 409);
  await forget(entities, sticker);
  await entities.BookSticker.update(sticker.id, { kind: "street", book_id: null, title: book.title, author: book.author || "", isbn: book.isbn || "", cover_image });
}
async function forgetOldFinds(entities, now = Date.now()) {
  for (const f of await entities.StickerFind.list("created_date", 1e3)) if (!fresh(f, KEEP_FINDS, now)) await entities.StickerFind.delete(f.id);
}
export {
  KEEP_FINDS,
  MAX_FINDS,
  answer,
  borrow,
  claim,
  forgetOldFinds,
  found,
  giveAway,
  homeView,
  inHand,
  release
};
