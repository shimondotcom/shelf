// What Dewey tells the admins about new things on Shelf: the words, and turning it off and on.
// functions/shared/adminUpdates.ts decides when; sendAdminUpdates sends it. Only admins see
// this, so it's in English and Hebrew only, like the admin page.
import { readState, saveState } from '../shared/adminUpdates.js';
import { answerIdea, ideaButton, openIdea } from '../shared/ideas.js';
import { dayIn } from '../shared/nudges.js';
import { emailKit } from '../shared/emailLanguage.js';
import { publicName } from '../shared/groups.js';
import { NO, YES } from './tasks.js';

const WORDS = {
  en: {
    someone: 'Someone without a name',
    person: (name, did) => `${name} ${did}`,
    joined: 'joined Shelf',
    waitlist: 'joined the waitlist',
    books: (n) => (n === 1 ? 'added a book' : `added ${n} books`),
    asked: (title, more) => `asked to borrow "${title}"${more ? ` and ${more} more` : ''}`,
    group: (name) => `started the group "${name}"`,
    more: (n) => (n === 1 ? 'and 1 more person' : `and ${n} more people`),
    summary: 'New on Shelf since my last update:',
    newPeople: (n) => (n === 1 ? '1 new person' : `${n} new people`),
    newBooks: (n) => (n === 1 ? '1 book' : `${n} books`),
    requests: (n) => (n === 1 ? '1 borrow request' : `${n} borrow requests`),
    newGroups: (n) => (n === 1 ? '1 group' : `${n} groups`),
    hint: 'I\'ll tell you when people join, add books, ask to borrow or start a group. To stop, text "stop updates".',
    off: 'OK, no more updates about what\'s new on Shelf. To get them again, text "start updates".',
    on: '✓ I\'ll tell you what\'s new on Shelf. On busy days it\'s one summary in the evening.',
    idea: {
      yes: '✓ Got it, we\'ll build it. You\'ll hear in the project when it\'s live.',
      no: 'OK, not now. I\'ve noted it.',
      done: 'That one is already taken care of.',
      gone: 'I can\'t find that idea anymore.',
    },
    today: 'today',
    since: (from) => `since ${from}`,
    between: (from, to) => (from === to ? `on ${from}` : `from ${from} to ${to}`),
    nobody: (when) => `Nobody new joined Shelf ${when}.`,
    signedUp: (n, when) => `📚 ${n === 1 ? '1 person' : `${n} people`} joined Shelf ${when}:`,
    waits: 'on the waitlist',
  },
  // Written around the name, so that it fits everyone.
  he: {
    someone: 'מישהו בלי שם',
    person: (name, did) => `${name}: ${did}`,
    joined: 'הצטרפות ל-Shelf',
    waitlist: 'הצטרפות לרשימת ההמתנה',
    books: (n) => (n === 1 ? 'ספר חדש' : `${n} ספרים חדשים`),
    asked: (title, more) => `בקשה לשאול את "${title}"${more ? ` ועוד ${more}` : ''}`,
    group: (name) => `קבוצה חדשה, "${name}"`,
    more: (n) => (n === 1 ? 'ועוד אדם אחד' : `ועוד ${n} אנשים`),
    summary: 'מה חדש ב-Shelf מאז העדכון הקודם:',
    newPeople: (n) => (n === 1 ? 'מצטרף אחד' : `${n} מצטרפים`),
    newBooks: (n) => (n === 1 ? 'ספר אחד' : `${n} ספרים`),
    requests: (n) => (n === 1 ? 'בקשת השאלה אחת' : `${n} בקשות השאלה`),
    newGroups: (n) => (n === 1 ? 'קבוצה אחת' : `${n} קבוצות`),
    hint: 'אעדכן אתכם כשמצטרפים, מוסיפים ספרים, מבקשים לשאול או פותחים קבוצה. כדי להפסיק, כתבו לי "להפסיק עדכונים".',
    off: 'בסדר, לא אשלח יותר עדכונים על מה שחדש ב-Shelf. כדי לקבל אותם שוב, כתבו לי "להפעיל עדכונים".',
    on: '✓ אעדכן אתכם מה חדש ב-Shelf. בימים עמוסים זה יהיה סיכום אחד בערב.',
    idea: {
      yes: '✓ מעולה, נבנה את זה. העדכון יגיע בפרויקט כשזה יעלה לאוויר.',
      no: 'בסדר, לא עכשיו. רשמתי.',
      done: 'הרעיון הזה כבר טופל.',
      gone: 'אני לא מוצא את הרעיון הזה יותר.',
    },
    today: 'היום',
    since: (from) => `מאז ${from}`,
    between: (from, to) => (from === to ? `ב-${from}` : `בין ${from} ל-${to}`),
    nobody: (when) => `אין מצטרפים חדשים ל-Shelf ${when}.`,
    signedUp: (n, when) => `📚 ${n === 1 ? 'מצטרף אחד' : `${n} מצטרפים`} ל-Shelf ${when}:`,
    waits: 'ברשימת ההמתנה',
  },
};
const words = (lang) => WORDS[lang] || WORDS.en;

const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trim()}…` : text);

function line(p, w, max) {
  const did = [
    p.joined && w.joined,
    p.waitlist && w.waitlist,
    p.books && w.books(p.books),
    p.asked.length && w.asked(short(p.asked[0], max), p.asked.length - 1),
    ...p.groups.slice(0, 1).map((name) => w.group(short(name, max))),
  ].filter(Boolean);
  return w.person(short(p.name || w.someone, 40), did.join(', '));
}

// For an admin who wrote to Dewey in the last 24 hours. people: byPerson().
export function updateText(people, lang, { summary = false, hint = false } = {}) {
  const w = words(lang);
  const shown = people.slice(0, 6).map((p) => line(p, w, 50));
  if (people.length > 6) shown.push(w.more(people.length - 6));
  const sum = (count) => people.reduce((n, p) => n + count(p), 0);
  const totals = [
    [sum((p) => (p.joined || p.waitlist ? 1 : 0)), w.newPeople], [sum((p) => p.books), w.newBooks],
    [sum((p) => p.asked.length), w.requests], [sum((p) => p.groups.length), w.newGroups],
  ].filter(([n]) => n).map(([n, say]) => say(n)).join(', ');
  const list = shown.length === 1 ? `📚 ${shown[0]}` : shown.map((s) => `• ${s}`).join('\n');
  return [
    summary && people.length > 1 ? `📚 ${w.summary} ${totals}.\n${list}` : list,
    hint && w.hint,
  ].filter(Boolean).join('\n\n');
}

// The same on one line, for the WhatsApp template.
export function updateLine(people, lang) {
  const w = words(lang);
  const shown = people.slice(0, 3).map((p) => line(p, w, 30));
  if (people.length > 3) shown.push(w.more(people.length - 3));
  return shown.join('; ');
}

const STOP = /^(?:(?:stop|cancel|no more|turn off) (?:the |my |admin )*updates|(?:להפסיק|תפסיק|תפסיקו|בלי|לבטל) (?:את )?(?:ה)?עדכונים)[\s.!]*$/i;
const START = /^(?:(?:start|resume|turn on) (?:the |my |admin )*updates|(?:להפעיל|להחזיר|תפעיל|תפעילו) (?:את )?(?:ה)?עדכונים)[\s.!]*$/i;

// 'off', 'on' or null. For anyone who isn't an admin it's an ordinary message.
export function updatesCommand(user, text, payload) {
  if (user?.role !== 'admin') return null;
  const t = String(text || '').trim();
  return payload === 'updates:stop' || STOP.test(t) ? 'off' : START.test(t) ? 'on' : null;
}

// Turned on again, it starts from now.
export async function setUpdates(user, lang, command, entities) {
  await saveState(entities, user, command === 'off'
    ? { ...(await readState(entities, user)), off: true }
    : { until: new Date().toISOString(), hinted: true });
  return words(lang)[command];
}

// "Yes" or "no" to an idea he asked about: a tap, or typed right after it. Null for anything else.
const BUILD = /^(?:yes,? |ok,? )?(?:please )?(?:build it|let'?s build it|לבנות|תבנו)[\s.!]*$/i;
export async function answerToIdea(user, lang, text, payload, entities) {
  if (user?.role !== 'admin') return null;
  const tapped = ideaButton(payload);
  const t = String(text || '').trim();
  const answer = tapped?.answer || (payload ? null : YES.test(t) || BUILD.test(t) ? 'yes' : NO.test(t) ? 'no' : null);
  if (!answer) return null;
  const id = tapped?.id || await openIdea(entities, user);
  return id ? words(lang).idea[await answerIdea(entities, user, { answer, id })] : null;
}

// "Any more signups today?", for admins. people: [{ name, waitlist, at }], everyone new lately;
// since and to: days as YYYY-MM-DD, or '' (then today).
const DAYS = /^\d{4}-\d\d-\d\d$/;
export function signupsText(people, lang, { since = '', to = '', zone, now = new Date() }) {
  const w = words(lang);
  const today = dayIn(zone, now);
  // The model only knows the date in UTC, which can be a day off around midnight.
  const utc = now.toISOString().slice(0, 10);
  const day = (d) => (!DAYS.test(d) || d >= utc || d >= today ? today : d);
  const [from, until] = [day(since), day(to)];
  const shown = people.filter((p) => { const d = dayIn(zone, new Date(p.at)); return d >= from && d <= until; });
  const date = (d) => emailKit(lang === 'he' ? 'he' : 'en').formatDate(d, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const when = from >= today ? w.today : until === today ? w.since(date(from)) : w.between(date(from), date(until));
  if (!shown.length) return w.nobody(when);
  return [
    w.signedUp(shown.length, when),
    ...shown.slice(0, 20).map((p) => `• ${short(publicName(p.name, '') || w.someone, 40)}${p.waitlist ? ` (${w.waits})` : ''}`),
    shown.length > 20 && w.more(shown.length - 20),
  ].filter(Boolean).join('\n');
}
