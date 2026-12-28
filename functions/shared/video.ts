// The video that shows how Shelf works, at /watch/<language> (src/pages/Watch.jsx). Dewey links to
// it in the first message to someone new from an invite link (server/agent/invite.js).
import { normEmail } from "./groups.ts";

export const watchUrl = (lang) => `${Deno.env.get("APP_URL") || "https://shelf.is"}/watch/${lang || "en"}`;

// How many times it was opened: one row a day, with no word about who.
export const VIDEO_OPENED = "video_opened";
export async function countOpened(entities, now = new Date()) {
  const { UsageEvent } = entities;
  const id = `${VIDEO_OPENED}:${now.toISOString().slice(0, 10)}`;
  const [row] = await UsageEvent.filter({ id }, null, 1);
  if (row) return UsageEvent.update(id, { count: (row.count || 0) + 1 });
  return UsageEvent.create({ id, kind: VIDEO_OPENED, user_email: "", count: 1 });
}

// People who joined before the link was in the hello and still have no books (Shimon, December
// 2026). They're picked by hand, once: users.extra.video_due holds the moment.
const OWED_FOR = 14 * 24 * 60 * 60 * 1000;
export async function owedVideo(entities, now = new Date()) {
  const users = (await entities.User.filter({ video_due: { $ne: null } }))
    .filter((u) => !u.disabled && now.getTime() - new Date(u.video_due).getTime() < OWED_FOR);
  if (!users.length) return [];
  const books = await entities.Book.filter({ owner_email: { $in: users.map((u) => normEmail(u.email)) } });
  const owners = new Set(books.map((b) => normEmail(b.owner_email)));
  return users.filter((u) => !owners.has(normEmail(u.email)));
}
