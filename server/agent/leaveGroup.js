// Leaving a group with the button in one of Dewey's messages, and coming back (Shimon, December
// 2026: someone tapped it by accident, was out at once and couldn't get back in). A tap only
// asks. Whoever left can come back by themselves, however they left, but never someone an
// admin removed.
//
// users.extra.leave_ask: { id, name, at }, what he asked. Only their next words answer it.
import { bringBack, leaveGroup, leftLately } from '../shared/invites.js';
import { leftNow, onlyAdmin } from './invite.js';
import { say } from './lang.js';
import { NO, YES } from './tasks.js';
import { toEnglish } from './words.js';

const HOUR = 3600000;
const WEEK = 7 * 24 * HOUR;

const LEAVE = /^(?:leave(?: it| the group)?|לצאת(?: מהקבוצה)?)[.! ]*$/i;
// Only about leaving or coming back, so it can't mean a book.
const BACK = /\b(?:did ?n['’]?t|did not|don['’]?t|do not|never) (?:mean|want|intend|meant|wanted) to (?:leave|exit|quit)\b|\b(?:left|leave|leaving|exited)\b.{0,40}\b(?:by|a) (?:mistake|accident)\b|\b(?:mistake|accident(?:ally)?)\b.{0,20}\b(?:left|leave|leaving)\b|\b(?:put|add|let|bring|get) me back\b|\bre-?join\b|\brestore (?:my )?(?:account )?(?:access|membership)\b|(?:^|\s)לא (?:התכוונתי|רציתי) (?:לצאת|לעזוב)|יצאתי.{0,20}בטעות|בטעות.{0,10}יצאתי|(?:להחזיר|תחזירו?|תחזירי|החזירו) אותי/iu;
// Could be about anything, so it only counts right after they left.
const OOPS = /^(?:(?:oops|sorry|no|wait|אופס|סליחה)[\s,.!]*)*(?:undo|oops|(?:it|that|this) was (?:a|by) (?:mistake|accident)|(?:by |a )?(?:mistake|accident)|i did ?n['’]?t mean (?:to|it|that|to do (?:that|it|this))|ביטול|בטל|בטעות|(?:זו? )?(?:הי[יי]?תה )?טעות|לא התכוונתי)[\s.!]*$/iu;

export const rejoined = (lang, name) => (name
  ? say(lang, "✓ You're back in {name}.", { name })
  : say(lang, "I can't find a group you left this week. Ask someone in it for its invitation, and you're back in."));

export async function askToLeave({ user, contact }, membership, entities, now = Date.now()) {
  const name = membership.group_name;
  await entities.User.update(user.id, { leave_ask: { id: membership.id, name, at: now } });
  return `${say(contact.lang, "Leave {name}? You and its members would no longer see each other's books there.", { name })} ${say(contact.lang, 'Reply yes or no.')}`;
}

// The answer to that, or someone who wants to come back. Null when it's about something else.
export async function readLeaving({ user, contact, text, payload }, entities, now = Date.now()) {
  const written = String(text || '').trim();
  if (!written && !payload) return null; // a photo or a voice message
  const { lang } = contact;
  const said = payload ? '' : toEnglish(written, lang)?.text || written;
  const ask = user.leave_ask;
  if (ask) {
    await entities.User.update(user.id, { leave_ask: null });
    if (now - ask.at < HOUR && NO.test(said)) return say(lang, "OK, you're still in {name}.", { name: ask.name });
    if (now - ask.at < HOUR && (YES.test(said) || LEAVE.test(said))) {
      const membership = await entities.GroupMembership.get(ask.id).catch(() => null);
      if (membership?.status !== 'active') return say(lang, "That's already been taken care of.");
      return await leaveGroup(entities, membership) ? leftNow(lang, ask.name) : onlyAdmin(lang, ask.name);
    }
  }
  if (!said || said.length > 120) return null;
  const sure = BACK.test(said);
  if (!sure && !OOPS.test(said)) return null;
  const left = await leftLately(entities, user, sure ? WEEK : HOUR, now);
  if (!left) return null;
  if (!sure) {
    // "Undo" is about the last thing they did, which can also be books or another group.
    const { last_added: added } = user.agent_state || {};
    if (added?.at > left.at || left.joinedSince) return null;
  }
  const name = await bringBack(entities, user, left.membership);
  return name ? rejoined(lang, name) : null;
}

// In words the patterns don't know (`rejoin` in interpret.js). -> the group's name, or null
export async function rejoin(entities, user) {
  const left = await leftLately(entities, user, WEEK);
  return left ? bringBack(entities, user, left.membership) : null;
}
