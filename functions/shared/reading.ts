// What someone is reading, and which page they're on. Dewey (server/agent/reading.js) and
// the website (ReadingNow.jsx) both go through here. Only the reader sees any of it, except
// what they share on a group's reading board (readingBoard.ts).
//
// It follows the shelf's own "currently reading" (books.status = 'personal'):
//   - starting a book from your own shelf marks it that way, so nobody asks for it
//   - a book marked on the website is one you're reading, even before you say a page
//   - finishing or stopping frees the copy again, if reading is what held it
//   - freeing or lending the copy anywhere else ends the reading here
// A book kept private for another reason (only_me) isn't one you're reading. On a shared shelf
// (household.ts) either may read any book; read_by_email says who, when it isn't the owner.
import { normEmail } from "./groups.ts";
import { readerOf, runsBook, shelfBooks } from "./household.ts";
import { dayIn, zoneOf } from "./nudges.ts";

export const ACTIONS = ["update", "finish", "stop"];
const MAX_PAGE = 20000;
const LOG_DAYS = 400;

// The person's own calendar day, for the days in a row (see nudges.ts for the time zone).
export const dayOf = (user, now = new Date()) => dayIn(zoneOf(user), now);

export const daysBefore = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const dayBefore = (day) => daysBefore(day, 1);

// Days in a row with some reading, up to today. Not having read yet today doesn't end it.
export function streakOf(rows, today) {
  const days = new Set(rows.flatMap((r) => (r.log || []).map((l) => l.day)));
  let day = days.has(today) ? today : dayBefore(today);
  let n = 0;
  while (days.has(day)) { n++; day = dayBefore(day); }
  return n;
}

// Pages, days and books read from `from` up to (not including) `until`. A log entry's own
// `from` is the page that day began on; older entries without one count from the entry before.
export function readSince(rows, from, until = "9999") {
  let pages = 0;
  let books = 0;
  const days = new Set();
  for (const row of rows) {
    const log = row.log || [];
    const during = log.filter((l) => l.day >= from && l.day < until);
    if (during.length) books++;
    for (const entry of during) {
      days.add(entry.day);
      const start = entry.from ?? log[log.indexOf(entry) - 1]?.page;
      if (start && entry.page > start) pages += entry.page - start;
    }
  }
  return { pages, days: days.size, books };
}

// The last 7 days, today included, and the 7 before them if there was any reading then.
export const WEEK = 7;
export function weekOf(rows, today) {
  const from = daysBefore(today, WEEK - 1);
  const before = readSince(rows, daysBefore(from, WEEK), from);
  return { ...readSince(rows, from), before: before.days ? before : null };
}

const whole = (n, max = MAX_PAGE) => (Number.isFinite(Number(n)) && Number(n) >= 1 && Number(n) <= max ? Math.round(Number(n)) : null);
const text = (s, max) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

const view = (r) => ({
  id: r.id || "",
  book_id: r.book_id || "",
  title: r.title,
  author: r.author || "",
  cover_image: r.cover_image || "",
  page: r.page || null,
  pages: r.pages || null,
  percent: r.page && r.pages ? Math.min(100, Math.round((r.page / r.pages) * 100)) : null,
});

const fromBook = (b) => ({ book_id: b.id, title: b.title, author: b.author || "", cover_image: b.cover_image || "", pages: whole(b.pages) });
const isReading = (b) => b.status === "personal" && !b.only_me;

async function load(db, user, now) {
  const me = normEmail(user.email);
  const rows = await db.Reading.filter({ user_email: me }, "-read_at", 2000);
  const mine = (await shelfBooks(db, user, { status: "personal" }, 500)).filter((b) => readerOf(b) === me);
  const held = rows.filter((r) => r.status === "reading" && r.held && !mine.some((b) => b.id === r.book_id));
  const books = held.length ? await db.Book.filter({ id: { $in: held.map((r) => r.book_id) } }, null, held.length) : [];
  for (const r of held) {
    const book = books.find((b) => b.id === r.book_id);
    // Freed on the website ("Done reading"), or lent out. A deleted book can still be read.
    const patch = !book ? { held: false }
      : book.status === "available" ? { status: "finished", held: false, finished_at: now.toISOString() } : { status: "stopped", held: false };
    Object.assign(r, await db.Reading.update(r.id, patch));
  }
  const active = rows.filter((r) => r.status === "reading");
  const marked = mine.filter((b) => isReading(b) && !active.some((r) => r.book_id === b.id)).map(fromBook);
  return { rows, active: [...active, ...marked] };
}

export async function listReading(db, user, now = new Date()) {
  const { rows, active } = await load(db, user, now);
  const last_day = rows.flatMap((r) => (r.log || []).map((l) => l.day)).sort().at(-1) || null;
  return { reading: active.map(view), streak: streakOf(rows, dayOf(user, now)), week: weekOf(rows, dayOf(user, now)), last_day };
}

// Changes one book: { action, id?, book_id?, title?, author?, cover_image?, page?, pages?, percent? }.
// `id` or `book_id` picks one they're already reading; otherwise it starts a new one.
export async function saveReading(db, user, ask, now = new Date()) {
  const { action } = ask;
  if (!ACTIONS.includes(action)) return { status: 400, error: "Something went wrong. Please try again." };
  const me = normEmail(user.email);
  const today = dayOf(user, now);
  const at = now.toISOString();
  const { rows, active } = await load(db, user, now);

  let row = active.find((r) => (ask.id ? r.id === ask.id : ask.book_id && r.book_id === ask.book_id));
  if (ask.id && !row) return { status: 404, error: "Something went wrong. Please try again." };

  // Their own copy, or one they have on loan. Anyone else's is just a title.
  const bookId = row?.book_id || ask.book_id;
  const found = bookId ? (await db.Book.filter({ id: bookId }, null, 1))[0] : null;
  // Also a book of whoever they share a shelf with, unless that person is reading it.
  const own = !!found && await runsBook(db, user, found) && (found.status !== "personal" || readerOf(found) === me);
  const reader = own && normEmail(found.owner_email) !== me ? { read_by_email: me } : {};
  const book = own || (found && normEmail(found.borrower_email) === me) ? found : null;
  const started = !row;
  if (!row) {
    const title = text(book?.title || ask.title, 300);
    if (!title || action === "stop") return { status: 400, error: "Something went wrong. Please try again." };
    row = { ...(book ? fromBook(book) : { title, author: text(ask.author, 200), cover_image: "", pages: whole(ask.pages) }) };
  }

  const patch = { read_at: at };
  // A cover found since (server/agent/covers.js), also for their own copy.
  const cover = /^https:\/\//.test(ask.cover_image || "") ? ask.cover_image : "";
  if (cover && !row.cover_image) Object.assign(patch, { cover_image: cover });
  if (cover && own && !book.cover_image) await db.Book.update(book.id, { cover_image: cover });
  // A book they were reading that is now on their shelf.
  if (row.id && !row.book_id && book) Object.assign(patch, { book_id: book.id });
  const before = row.page || 0;
  let pages = whole(ask.pages) || row.pages || null;
  let page = whole(ask.page);
  const percent = Number(ask.percent);
  if (!page && percent > 0 && percent <= 100 && pages) page = Math.max(1, Math.round((percent / 100) * pages));
  if (action === "finish") page = pages || page;
  // Editions differ: a page past the end means ours is a shorter one.
  const outgrown = page && pages && page > pages ? pages : null;
  if (outgrown) pages = null;
  patch.pages = pages;
  if (page) patch.page = page;

  // One entry a day, only for reading on. `from` is the page the day began on, for how much
  // they read (readSince). A first page has nothing before it, so it counts for none.
  const log = [...(row.log || [])];
  const last = log.at(-1);
  const wentOn = page > before;
  if (page && last?.day === today) log[log.length - 1] = { day: today, page, from: Math.min(page, last.from || log.at(-2)?.page || last.page || page) };
  else if (wentOn || (action === "finish" && !page)) log.push({ day: today, page: page || before || null, from: before || page || null });
  patch.log = log.slice(-LOG_DAYS);

  let marked = false;
  let freed = false;
  const shelf = (status) => db.Book.update(book.id, { status, status_updated_at: at, ...(status === "personal" && reader) });
  if (action === "update") {
    if (own && book.status === "available") {
      await shelf("personal");
      marked = true;
    } else if (own && isReading(book)) {
      // They're still on it, so the monthly "still reading?" can wait.
      await db.Book.update(book.id, { status_updated_at: at, personal_last_checkin: at });
    }
    patch.held = own && (marked || isReading(book));
  } else {
    if (own && isReading(book) && (row.held || !row.id)) {
      await shelf("available");
      freed = true;
    }
    Object.assign(patch, { status: action === "finish" ? "finished" : "stopped", held: false, ...(action === "finish" && { finished_at: at }) });
  }

  const saved = row.id
    ? await db.Reading.update(row.id, patch)
    : await db.Reading.create({ user_email: me, book_id: row.book_id || null, title: row.title, author: row.author || null, cover_image: row.cover_image || null, status: "reading", ...patch });
  const all = [saved, ...rows.filter((r) => r.id !== saved.id)];
  return {
    item: view(saved),
    started,
    gained: before && wentOn ? page - before : 0,
    outgrown,
    marked,
    freed,
    streak: streakOf(all, today),
    first_today: wentOn && last?.day !== today,
    finished_this_year: all.filter((r) => r.status === "finished" && dayOf(user, new Date(r.finished_at)).slice(0, 4) === today.slice(0, 4)).length,
  };
}
