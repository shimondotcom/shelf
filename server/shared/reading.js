import { normEmail } from "./groups.js";
import { readerOf, runsBook, shelfBooks } from "./household.js";
import { dayIn, zoneOf } from "./nudges.js";
const ACTIONS = ["update", "finish", "stop"];
const MAX_PAGE = 2e4;
const LOG_DAYS = 400;
const dayOf = (user, now = /* @__PURE__ */ new Date()) => dayIn(zoneOf(user), now);
const daysBefore = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const dayBefore = (day) => daysBefore(day, 1);
function streakOf(rows, today) {
  const days = new Set(rows.flatMap((r) => (r.log || []).map((l) => l.day)));
  let day = days.has(today) ? today : dayBefore(today);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = dayBefore(day);
  }
  return n;
}
function readSince(rows, from, until = "9999") {
  let pages = 0;
  let books = 0;
  const days = /* @__PURE__ */ new Set();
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
const WEEK = 7;
function weekOf(rows, today) {
  const from = daysBefore(today, WEEK - 1);
  const before = readSince(rows, daysBefore(from, WEEK), from);
  return { ...readSince(rows, from), before: before.days ? before : null };
}
const whole = (n, max = MAX_PAGE) => Number.isFinite(Number(n)) && Number(n) >= 1 && Number(n) <= max ? Math.round(Number(n)) : null;
const text = (s, max) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);
const view = (r) => ({
  id: r.id || "",
  book_id: r.book_id || "",
  title: r.title,
  author: r.author || "",
  cover_image: r.cover_image || "",
  page: r.page || null,
  pages: r.pages || null,
  percent: r.page && r.pages ? Math.min(100, Math.round(r.page / r.pages * 100)) : null
});
const fromBook = (b) => ({ book_id: b.id, title: b.title, author: b.author || "", cover_image: b.cover_image || "", pages: whole(b.pages) });
const isReading = (b) => b.status === "personal" && !b.only_me;
async function load(db, user, now) {
  const me = normEmail(user.email);
  const rows = await db.Reading.filter({ user_email: me }, "-read_at", 2e3);
  const mine = (await shelfBooks(db, user, { status: "personal" }, 500)).filter((b) => readerOf(b) === me);
  const held = rows.filter((r) => r.status === "reading" && r.held && !mine.some((b) => b.id === r.book_id));
  const books = held.length ? await db.Book.filter({ id: { $in: held.map((r) => r.book_id) } }, null, held.length) : [];
  for (const r of held) {
    const book = books.find((b) => b.id === r.book_id);
    const patch = !book ? { held: false } : book.status === "available" ? { status: "finished", held: false, finished_at: now.toISOString() } : { status: "stopped", held: false };
    Object.assign(r, await db.Reading.update(r.id, patch));
  }
  const active = rows.filter((r) => r.status === "reading");
  const marked = mine.filter((b) => isReading(b) && !active.some((r) => r.book_id === b.id)).map(fromBook);
  return { rows, active: [...active, ...marked] };
}
async function listReading(db, user, now = /* @__PURE__ */ new Date()) {
  const { rows, active } = await load(db, user, now);
  const last_day = rows.flatMap((r) => (r.log || []).map((l) => l.day)).sort().at(-1) || null;
  return { reading: active.map(view), streak: streakOf(rows, dayOf(user, now)), week: weekOf(rows, dayOf(user, now)), last_day };
}
async function saveReading(db, user, ask, now = /* @__PURE__ */ new Date()) {
  const { action } = ask;
  if (!ACTIONS.includes(action)) return { status: 400, error: "Something went wrong. Please try again." };
  const me = normEmail(user.email);
  const today = dayOf(user, now);
  const at = now.toISOString();
  const { rows, active } = await load(db, user, now);
  let row = active.find((r) => ask.id ? r.id === ask.id : ask.book_id && r.book_id === ask.book_id);
  if (ask.id && !row) return { status: 404, error: "Something went wrong. Please try again." };
  const bookId = row?.book_id || ask.book_id;
  const found = bookId ? (await db.Book.filter({ id: bookId }, null, 1))[0] : null;
  const own = !!found && await runsBook(db, user, found) && (found.status !== "personal" || readerOf(found) === me);
  const reader = own && normEmail(found.owner_email) !== me ? { read_by_email: me } : {};
  const book = own || found && normEmail(found.borrower_email) === me ? found : null;
  const started = !row;
  if (!row) {
    const title = text(book?.title || ask.title, 300);
    if (!title || action === "stop") return { status: 400, error: "Something went wrong. Please try again." };
    row = { ...book ? fromBook(book) : { title, author: text(ask.author, 200), cover_image: "", pages: whole(ask.pages) } };
  }
  const patch = { read_at: at };
  const cover = /^https:\/\//.test(ask.cover_image || "") ? ask.cover_image : "";
  if (cover && !row.cover_image) Object.assign(patch, { cover_image: cover });
  if (cover && own && !book.cover_image) await db.Book.update(book.id, { cover_image: cover });
  if (row.id && !row.book_id && book) Object.assign(patch, { book_id: book.id });
  const before = row.page || 0;
  let pages = whole(ask.pages) || row.pages || null;
  let page = whole(ask.page);
  const percent = Number(ask.percent);
  if (!page && percent > 0 && percent <= 100 && pages) page = Math.max(1, Math.round(percent / 100 * pages));
  if (action === "finish") page = pages || page;
  const outgrown = page && pages && page > pages ? pages : null;
  if (outgrown) pages = null;
  patch.pages = pages;
  if (page) patch.page = page;
  const log = [...row.log || []];
  const last = log.at(-1);
  const wentOn = page > before;
  if (page && last?.day === today) log[log.length - 1] = { day: today, page, from: Math.min(page, last.from || log.at(-2)?.page || last.page || page) };
  else if (wentOn || action === "finish" && !page) log.push({ day: today, page: page || before || null, from: before || page || null });
  patch.log = log.slice(-LOG_DAYS);
  let marked = false;
  let freed = false;
  const shelf = (status) => db.Book.update(book.id, { status, status_updated_at: at, ...status === "personal" && reader });
  if (action === "update") {
    if (own && book.status === "available") {
      await shelf("personal");
      marked = true;
    } else if (own && isReading(book)) {
      await db.Book.update(book.id, { status_updated_at: at, personal_last_checkin: at });
    }
    patch.held = own && (marked || isReading(book));
  } else {
    if (own && isReading(book) && (row.held || !row.id)) {
      await shelf("available");
      freed = true;
    }
    Object.assign(patch, { status: action === "finish" ? "finished" : "stopped", held: false, ...action === "finish" && { finished_at: at } });
  }
  const saved = row.id ? await db.Reading.update(row.id, patch) : await db.Reading.create({ user_email: me, book_id: row.book_id || null, title: row.title, author: row.author || null, cover_image: row.cover_image || null, status: "reading", ...patch });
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
    finished_this_year: all.filter((r) => r.status === "finished" && dayOf(user, new Date(r.finished_at)).slice(0, 4) === today.slice(0, 4)).length
  };
}
export {
  ACTIONS,
  WEEK,
  dayOf,
  daysBefore,
  listReading,
  readSince,
  saveReading,
  streakOf,
  weekOf
};
