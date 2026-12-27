// What Dewey tells the admins about new things on Shelf: the words, and turning it off and on.
// functions/shared/adminUpdates.ts decides when; sendAdminUpdates sends it. Only admins see
// this, so it's in English and Hebrew only, like the admin page.
import { readState, saveState } from '../shared/adminUpdates.js';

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
