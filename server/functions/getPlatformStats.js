// Generated from functions/getPlatformStats.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { bookWorth } from "../shared/bookWorth.js";
import { damageCovered, depositsEnabled } from "../shared/deposits.js";
let cached = null;
let cachedAt = 0;
const TTL_MS = 60 * 60 * 1e3;
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const now = Date.now();
    if (cached && now - cachedAt < TTL_MS) {
      return Response.json({ ...cached, deposits: depositsEnabled(), damage: damageCovered(), cached: true });
    }
    const books = await api.asServiceRole.entities.Book.list("-created_date", 1e5);
    const totalBooks = books.length;
    const availableBooks = books.filter((b) => b.status === "available").length;
    const owners = new Set(books.map((b) => b.owner_email).filter(Boolean));
    cached = {
      totalBooks,
      availableBooks,
      sharingMembers: owners.size,
      worth: bookWorth(books)
    };
    cachedAt = now;
    return Response.json({ ...cached, deposits: depositsEnabled(), damage: damageCovered(), cached: false });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
