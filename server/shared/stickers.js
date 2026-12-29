import { isBlankCover } from "./blankCover.js";
import { findBookcase } from "./bookcases.js";
import { bookByIsbn, mapBook, searchBooks } from "./isbndb.js";
import { dayIn } from "./nudges.js";
const DAY = 24 * 60 * 60 * 1e3;
const MAX_EVENTS = 12;
const MAX_LOOKUPS = 30;
const SHOWN = 30;
const REPEAT = 10 * 60 * 1e3;
class StickerError extends Error {
  status;
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const CODE = /^[2-9BCDFGHJKMNPQRSTVWXYZ]{7}$/;
const normCode = (code) => String(code || "").trim().toUpperCase();
async function findSticker(entities, code) {
  const c = normCode(code);
  return CODE.test(c) ? (await entities.BookSticker.filter({ code: c }, null, 1))[0] || null : null;
}
function plainLine(text, max = 150) {
  const line = String(text || "").replace(/[\p{Cc}\p{Cf}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
  if (/https?:|www\.|\b[\w-]+\.(com|net|org|io|co|il|is|me|ru|info|biz|xyz|link|ly)\b/i.test(line)) throw new StickerError("That doesn't look like a book title.");
  return line;
}
const bookcase = (entities, id) => findBookcase({ asServiceRole: { entities } }, id);
const PLACE = ["id", "name", "name_he", "address", "address_he", "area", "area_he", "city", "city_he"];
const placeOf = (b) => Object.fromEntries(PLACE.filter((f) => b[f]).map((f) => [f, b[f]]));
async function stickerPage(entities, sticker) {
  const events = await entities.StickerEvent.filter({ sticker_id: sticker.id }, "-created_date", 200);
  const moves = events.filter((e) => e.kind !== "named");
  const ids = [...new Set(moves.map((e) => e.bookcase_id).filter(Boolean))];
  const places = (await Promise.all(ids.map((id) => bookcase(entities, id)))).filter(Boolean);
  const placeById = new Map(places.map((b) => [b.id, placeOf(b)]));
  return {
    code: sticker.code,
    book: sticker.title ? { title: sticker.title, author: sticker.author || "", isbn: sticker.isbn || "", cover_image: sticker.cover_image || "" } : null,
    // new: nobody said yet. left: at a bookcase. taken: with a reader.
    state: moves[0]?.kind || "new",
    journey: moves.slice(0, SHOWN).map((e) => ({ kind: e.kind, day: dayIn("Asia/Jerusalem", new Date(e.created_date)), place: placeById.get(e.bookcase_id) || null })),
    stops: moves.filter((e) => e.kind === "left").length
  };
}
const recent = (events, now) => events.filter((e) => now - new Date(e.created_date).getTime() < DAY);
async function addEvent(entities, sticker, event) {
  const now = Date.now();
  const events = await entities.StickerEvent.filter({ sticker_id: sticker.id }, "-created_date", MAX_EVENTS + 1);
  const last = events.find((e) => e.kind !== "named");
  if (event.kind !== "named" && last?.kind === event.kind && (last.bookcase_id || null) === (event.bookcase_id || null) && now - new Date(last.created_date).getTime() < REPEAT) return;
  if (recent(events, now).length >= MAX_EVENTS) throw new StickerError("This book has had a busy day. Try again tomorrow.", 429);
  await entities.StickerEvent.create({ sticker_id: sticker.id, ...event, created_by: "", created_by_id: "" });
}
const taken = (entities, sticker) => addEvent(entities, sticker, { kind: "taken" });
async function left(entities, sticker, bookcaseId) {
  const place = bookcaseId ? await bookcase(entities, String(bookcaseId)) : null;
  if (!place || place.gone) throw new StickerError("Choose a bookcase from the list.");
  await addEvent(entities, sticker, { kind: "left", bookcase_id: place.id });
  return place;
}
async function countLookup(entities, sticker) {
  const day = dayIn("UTC", /* @__PURE__ */ new Date());
  const n = sticker.lookups?.day === day ? sticker.lookups.n : 0;
  if (n >= MAX_LOOKUPS) throw new StickerError("This book has had a busy day. Try again tomorrow.", 429);
  await entities.BookSticker.update(sticker.id, { lookups: { day, n: n + 1 } });
}
const isbnOf = (text) => String(text || "").replace(/[^0-9Xx]/g, "").toUpperCase();
const validIsbn = (isbn) => /^(97[89]\d{10}|\d{9}[\dX])$/.test(isbn);
const shown = async (raw) => {
  const b = mapBook(raw);
  return { title: b.title, author: b.author, isbn: b.isbn13 || b.isbn10 || "", cover_image: b.cover_image && !await isBlankCover(b.cover_image) ? b.cover_image : "" };
};
async function lookUp(entities, sticker, { isbn, title }, key) {
  const code = isbnOf(isbn);
  if (isbn && !validIsbn(code)) return { books: [] };
  const query = isbn ? "" : plainLine(title);
  if (!isbn && query.length < 2) return { books: [] };
  await countLookup(entities, sticker);
  const found = isbn ? [await bookByIsbn(key, code)].filter(Boolean) : await searchBooks(key, query);
  const books = (await Promise.all(found.map(shown))).filter((b) => b.title);
  return { books: books.filter((b, i) => books.findIndex((x) => x.title === b.title && x.author === b.author) === i) };
}
async function nameBook(entities, sticker, { isbn, title, author }, key) {
  const code = isbnOf(isbn);
  let book = null;
  if (validIsbn(code)) {
    await countLookup(entities, sticker);
    const raw = await bookByIsbn(key, code).catch((e) => {
      console.error("sticker isbn", e.message);
      return null;
    });
    if (raw) book = { ...await shown(raw), isbn: code };
  }
  if (!book?.title) book = { title: plainLine(title), author: plainLine(author, 100), isbn: validIsbn(code) ? code : "", cover_image: "" };
  if (book.title.length < 2) throw new StickerError("What's the title of the book?");
  await addEvent(entities, sticker, { kind: "named" });
  await entities.BookSticker.update(sticker.id, book);
}
const BOOK = ["title", "author", "isbn", "cover_image"];
const bookOf = (row) => Object.fromEntries(BOOK.map((f) => [f, row[f] || ""]));
const sameBook = (a, b) => a.isbn && a.isbn === b.isbn || a.title.trim().toLowerCase() === b.title.trim().toLowerCase();
async function putIn(entities, sticker, { isbn, title, author, typed }, key) {
  let book = { isbn: isbnOf(isbn), title: String(title || ""), author: String(author || "") };
  if (typed) {
    const { books } = await lookUp(entities, sticker, { title }, key).catch((e) => {
      if (e.status === 429) throw e;
      console.error("sticker title", e.message);
      return { books: [] };
    });
    book = books.find((b) => sameBook(b, book)) || book;
  } else if (sticker.title && validIsbn(book.isbn) && !book.title) {
    const raw = await bookByIsbn(key, book.isbn);
    if (raw) book = { ...await shown(raw), isbn: book.isbn };
  }
  if (sticker.title) return { status: sameBook(bookOf(sticker), { ...book, title: book.title || "?" }) ? "same" : "used", title: sticker.title };
  try {
    await nameBook(entities, sticker, book, key);
  } catch (e) {
    if (e instanceof StickerError && e.status === 400) return { status: "no_book" };
    throw e;
  }
  return { status: "saved", title: (await findSticker(entities, sticker.code)).title };
}
async function activate(entities, sticker, { scan_id, bookcase_id, at, replace, ...details }, key) {
  if (!/^[\w-]{8,64}$/.test(String(scan_id || ""))) throw new StickerError("Unknown action");
  if ((await entities.StickerEvent.filter({ sticker_id: sticker.id, scan_id }, null, 1)).length) return { status: "saved", book: bookOf(sticker) };
  const place = await bookcase(entities, String(bookcase_id || ""));
  if (!place || place.gone) throw new StickerError("Choose a bookcase from the list.");
  const isbn = validIsbn(isbnOf(details.isbn)) ? isbnOf(details.isbn) : "";
  let book = null;
  if (isbn) {
    const raw = await bookByIsbn(key, isbn);
    if (raw) book = { ...await shown(raw), isbn };
  }
  const cover = /^https:\/\//.test(details.cover_image || "") ? details.cover_image : "";
  if (!book?.title) book = { title: plainLine(details.title), author: plainLine(details.author, 100), isbn, cover_image: "" };
  if (book.title.length < 2) return { status: "no_book" };
  book.cover_image ||= cover;
  if (sticker.title && !replace && !sameBook(bookOf(sticker), book)) return { status: "used", book: bookOf(sticker) };
  const now = Date.now();
  const scanned = new Date(at || now).getTime();
  const created_date = new Date(scanned > now - 7 * DAY && scanned <= now ? scanned : now).toISOString();
  const was = bookOf(sticker);
  await entities.BookSticker.update(sticker.id, book);
  await entities.StickerEvent.create({ sticker_id: sticker.id, kind: "left", bookcase_id: place.id, scan_id, was, created_date, created_by: "", created_by_id: "" });
  return { status: "saved", book };
}
async function undoActivation(entities, sticker, scanId) {
  const [event] = scanId ? await entities.StickerEvent.filter({ sticker_id: sticker.id, scan_id: String(scanId) }, null, 1) : [];
  if (!event) return;
  await entities.StickerEvent.delete(event.id);
  await entities.BookSticker.update(sticker.id, bookOf(event.was || {}));
}
export {
  CODE,
  MAX_EVENTS,
  MAX_LOOKUPS,
  StickerError,
  activate,
  findSticker,
  left,
  lookUp,
  nameBook,
  normCode,
  plainLine,
  putIn,
  stickerPage,
  taken,
  undoActivation
};
