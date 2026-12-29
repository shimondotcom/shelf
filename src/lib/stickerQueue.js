// The books scanned with "Activate stickers" (src/components/admin/ActivateStickers.jsx). Kept on
// the phone and sent one at a time, so nothing is lost when the signal drops at a bookcase.
//
// item: { id, code, bookcase_id, at, isbn, title, author, cover_image, replace, status }
//   status: waiting (not sent yet), saved, or what has to be put right: unknown, no_book, used, failed

// What the camera read: { code } for a sticker, { isbn } for a book, else null.
export function readScan(text) {
  const t = String(text || "").trim();
  const code = t.match(/^https?:\/\/(?:www\.)?shelf\.is\/b\/([2-9BCDFGHJKMNPQRSTVWXYZ]{7})\/?$/i)?.[1];
  if (code) return { code: code.toUpperCase() };
  return /^97[89]\d{10}$/.test(t) ? { isbn: t } : null;
}

const KEY = "shelf_sticker_queue";
export function loadQueue(storage) {
  try {
    const { place = null, items = [] } = JSON.parse(storage.getItem(KEY)) || {};
    return { place, items };
  } catch {
    return { place: null, items: [] };
  }
}
export function saveQueue(storage, queue) {
  try { storage.setItem(KEY, JSON.stringify(queue)); } catch { /* private browsing, or full */ }
}

export const change = (items, id, data) => items.map((i) => (i.id === id ? { ...i, ...data } : i));

// Sends what's waiting, oldest first. Stops at the first one that can't get through; it's tried
// again later. send(item) -> the answer of activateSticker; it throws { status } when it can't.
export async function sendWaiting(items, send, onChange) {
  for (const item of items.filter((i) => i.status === "waiting").reverse()) {
    try {
      const { status, book } = await send(item);
      onChange(item.id, status === "used" ? { status, used_for: book.title } : { status, ...(book || {}) });
    } catch (e) {
      if (!e?.status || e.status >= 500 || e.status === 401 || e.status === 429) return false;
      onChange(item.id, { status: "failed", error: e.message });
    }
  }
  return true;
}
