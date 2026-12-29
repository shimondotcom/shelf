// What people tell us about street bookcases, anywhere in the world: a photo, a new one, or that
// one is gone (reportBookcase). Shimon, December 2026: the AI looks at every photo, so an admin is
// only asked when it can't tell, and always before one is taken off the map.
//
//   approve  the photo or bookcase goes on the map, or the gone one comes off
//   decline  nothing changes. Undoing an approved one puts everything back as it was
//
// A bookcase is never deleted, only marked gone, because signs and stickers name it. Until it's
// approved a photo is in a private bucket, and who sent it is only on the admin page.
import { bookcaseName, bookcasePlace, metersBetween } from "../../src/lib/bookcases.js";
import { findBookcase, listedBookcase } from "./bookcases.ts";

export const BUCKET = "bookcases";
const PUBLIC = "covers";
const DAY = 24 * 60 * 60 * 1000;
export const REPORTS_A_DAY = 20; // for one person
export const ASKS_A_DAY = 10; // on WhatsApp; the rest wait on the admin page
const CLOSE = 300; // metres between the photo and the bookcase, for phones that are a bit off
export const SAME = 25; // a new one this near to another is the same one
const KEEP_DECLINED = 30 * DAY;

export const REASONS = ["gone", "wrong_place", "not_public", "other"];

const number = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
export function spotOf(at) {
  const [lat, lng] = [number(at?.lat), number(at?.lng)];
  return lat === null || lng === null || Math.abs(lat) > 85 || Math.abs(lng) > 180 || (!lat && !lng) ? null : { lat, lng };
}
export const line = (text, most) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, most);

// What happens with a photo. look: what the AI saw, its faces blurred already
// (server/agent/bookcaseLook.js), null when it failed. meters: how far from the bookcase the photo
// was taken, null when nobody knows.
// -> { status, why }: why is what to tell the person, or why an admin is asked
export function judge(look, meters) {
  if (!look) return { status: "waiting", why: "no_answer" };
  if (!look.family_friendly) return { status: "declined", why: "unsuitable" };
  if (look.bookcase === "no") return { status: "declined", why: "not_bookcase" };
  if (!look.clear) return { status: "declined", why: "unclear" };
  if (look.faces_left) return { status: "waiting", why: "faces" };
  if (look.bookcase !== "yes") return { status: "waiting", why: "unsure" };
  if (look.copied) return { status: "waiting", why: "copied" };
  if (look.words_ok === false) return { status: "waiting", why: "words" };
  if (look.same === "no") return { status: "waiting", why: "another" };
  if (look.same === "yes" || (meters !== null && meters <= CLOSE)) return { status: "approved", why: "" };
  return { status: "waiting", why: meters === null ? "no_location" : "far" };
}

const file = async (bucket, path) => {
  const { data, error } = await bucket.download(path);
  if (error) throw new Error(error.message);
  return Buffer.from(await data.arrayBuffer());
};
const save = async (bucket, path, jpeg) => {
  const { error } = await bucket.upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
  if (error) throw new Error(error.message);
};
export async function removeFiles(bucket, paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  const { error } = await bucket.remove(list);
  if (error) console.error("bookcase photo delete", error.message);
}

export const newPath = (bookcase_id) => `${bookcase_id}/${crypto.randomUUID()}.jpg`;
export const savePending = async (storage, path, jpeg) => save(storage.from(BUCKET), path, jpeg);

const publicPath = (path) => `bookcases/${path}`;
async function publish(storage, path) {
  const to = storage.from(PUBLIC);
  await save(to, publicPath(path), await file(storage.from(BUCKET), path));
  return to.getPublicUrl(publicPath(path)).data.publicUrl;
}
// The private one stays, so it can still be put on the map after all.
const unpublish = (storage, path) => removeFiles(storage.from(PUBLIC), [publicPath(path)]);

// Writes to our row for a bookcase. One from OpenStreetMap gets a row the first time.
async function change(entities, id, fields) {
  if ((await entities.Bookcase.filter({ id }))[0]) return entities.Bookcase.update(id, fields);
  const listed = listedBookcase(id);
  if (!listed) throw new Error(`no bookcase ${id}`);
  return entities.Bookcase.create({ id, lat: listed.lat, lng: listed.lng, source: "openstreetmap", ...fields });
}

const NO_PHOTO = { photo: null, photo_credit: null, photo_page: null };

async function approve(entities, storage, r) {
  const photo = r.photo_path && r.kind !== "gone" ? await publish(storage, r.photo_path) : null;
  let before = null;
  if (r.kind === "gone") await change(entities, r.bookcase_id, { gone: true });
  if (r.kind === "photo") {
    const [row] = await entities.Bookcase.filter({ id: r.bookcase_id });
    before = row?.photo ? { photo: row.photo, photo_credit: row.photo_credit || null, photo_page: row.photo_page || null } : null;
    await change(entities, r.bookcase_id, { ...NO_PHOTO, photo });
  }
  if (r.kind === "new") {
    const [row] = await entities.Bookcase.filter({ id: r.bookcase_id });
    if (row) await entities.Bookcase.update(row.id, { gone: false, photo });
    else await entities.Bookcase.create({ id: r.bookcase_id, ...r.place, photo, source: "someone on Shelf", gone: false });
  }
  return { photo, before };
}

async function undo(entities, storage, r) {
  if (r.kind === "gone") await change(entities, r.bookcase_id, { gone: false });
  if (r.kind === "new") await entities.Bookcase.update(r.bookcase_id, { gone: true, photo: null });
  if (r.kind === "photo") {
    // The one it replaced comes back, now or when a newer one is undone too.
    const [row] = await entities.Bookcase.filter({ id: r.bookcase_id });
    if (row?.photo === r.photo) await entities.Bookcase.update(r.bookcase_id, r.before || NO_PHOTO);
    const newer = (await entities.BookcaseReport.filter({ bookcase_id: r.bookcase_id, kind: "photo" })).filter((o) => o.before?.photo === r.photo);
    for (const o of newer) await entities.BookcaseReport.update(o.id, { before: r.before || null });
  }
  if (r.photo) await unpublish(storage, r.photo_path);
  return { photo: null, before: null };
}

// answer: "approved" or "declined"; by: "ai" or the admin's user id.
// -> "approved", "declined", "same" (it already was) or "gone" (no such report)
export async function decide(entities, storage, id, answer, by, now = new Date()) {
  const r = (await entities.BookcaseReport.filter({ id: String(id) }))[0];
  if (!r) return "gone";
  if (r.status === answer) return "same";
  const waited = r.status === "waiting";
  const moved = answer === "approved" ? await approve(entities, storage, r) : r.status === "approved" ? await undo(entities, storage, r) : {};
  const done = { status: answer, decided_by: by, decided_at: now.toISOString() };
  await entities.BookcaseReport.update(r.id, { ...done, ...moved });
  // Others who said the same get the same answer.
  if (r.kind === "gone" && waited) {
    for (const other of await entities.BookcaseReport.filter({ bookcase_id: r.bookcase_id, kind: "gone", status: "waiting" })) await entities.BookcaseReport.update(other.id, done);
  }
  return answer;
}

// Declined photos are kept a month, in case the AI was wrong.
export async function sweepReports(entities, storage, now = Date.now()) {
  const old = (await entities.BookcaseReport.filter({ status: "declined" })).filter((r) => r.photo_path && now - new Date(r.decided_at).getTime() > KEEP_DECLINED);
  await removeFiles(storage.from(BUCKET), old.map((r) => r.photo_path));
  for (const r of old) await entities.BookcaseReport.update(r.id, { photo_path: null });
}

// When someone deletes their account: what they sent goes, except what's on the map, which never
// had their name on it.
export async function forgetReporter(entities, storage, email) {
  const mine = await entities.BookcaseReport.filter({ reporter_email: email });
  await removeFiles(storage.from(BUCKET), mine.map((r) => r.photo_path));
  for (const r of mine) await entities.BookcaseReport.delete(r.id);
}

// The bookcase a report is about, also one that isn't on the map yet.
export const aboutOf = async (api, r) => (r.kind === "new" ? { id: r.bookcase_id, ...r.place } : (await findBookcase(api, r.bookcase_id)) || { id: r.bookcase_id });
export const placeText = (b, lang) => [bookcaseName(b, lang), bookcasePlace(b, lang)].filter(Boolean).join(", ") || (lang === "he" ? "ספריית רחוב" : "a street bookcase");

export const nearest = (all, spot) => all.map((b) => ({ b, meters: metersBetween(b, spot) })).sort((x, y) => x.meters - y.meters)[0] || null;

export const bookcaseButton = (payload) => {
  const [, answer, id] = String(payload || "").match(/^bookcase:(yes|no):([\w-]+)$/) || [];
  return answer ? { answer, id } : null;
};
