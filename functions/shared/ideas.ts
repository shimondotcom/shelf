// New ideas people give Dewey (dewey_events, kind "suggestion") are put to Shelf's admins on
// WhatsApp, each with a yes and a no: "Should we build it?" (sendIdeaAsks). The answer is kept on
// the idea as `idea` = { asked_at, answer, answered_at, by }; whoever reads Dewey's chats builds
// what got a yes, and then marks it `reviewed`, like his mistakes.
//
// It's the idea in a few words, without anyone's name (ideas.js), never who had it.
import { normEmail } from "./groups.ts";

const DAY = 24 * 60 * 60 * 1000;
export const IDEAS_A_DAY = 5;
const RECENT = 7 * DAY; // older ones are left to the admin page

const same = (e) => String(e.wanted || "").toLowerCase().replace(/[?.!\s]+$/, "");
const time = (date) => new Date(date).getTime();

// The next idea to ask about, oldest first, or null. Never the same one twice, also when it was
// built or turned down before.
export function nextIdea(rows, now = new Date()) {
  const asked = rows.filter((e) => e.idea?.asked_at);
  if (asked.filter((e) => now.getTime() - time(e.idea.asked_at) < DAY).length >= IDEAS_A_DAY) return null;
  const known = new Set(rows.filter((e) => e.idea || e.reviewed).map(same));
  return rows.filter((e) => same(e) && !known.has(same(e)) && now.getTime() - time(e.created_date) < RECENT)
    .sort((a, b) => time(a.created_date) - time(b.created_date))[0] || null;
}

export const ideaButton = (payload) => {
  const [, answer, id] = String(payload || "").match(/^idea:(yes|no):([\w-]+)$/) || [];
  return answer ? { answer, id } : null;
};

// The idea a typed "yes" is about: the last thing Dewey sent this admin, when they haven't
// written to him since. Otherwise null, and a "yes" means whatever he asked in the chat.
export async function openIdea(entities, user) {
  const mine = { user_email: normEmail(user.email) };
  const [[last], [wrote]] = await Promise.all([
    entities.WhatsappAlert.filter(mine, "-created_date", 1), entities.DeweyEvent.filter(mine, "-created_date", 1),
  ]);
  if (last?.kind !== "idea_ask" || (wrote && time(wrote.created_date) > time(last.created_date))) return null;
  return last.id.split(":")[1];
}

// -> "yes", "no", "done" (built or turned down already) or "gone"
export async function answerIdea(entities, user, { answer, id }, now = new Date()) {
  const event = await entities.DeweyEvent.get(id).catch(() => null);
  if (event?.kind !== "suggestion") return "gone";
  if (event.reviewed) return "done";
  await entities.DeweyEvent.update(id, { idea: { ...event.idea, answer, answered_at: now.toISOString(), by: normEmail(user.email) } });
  return answer;
}
