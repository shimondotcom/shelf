// Dewey asks Shelf's admins about street bookcases, and takes their yes or no. English and Hebrew
// only, like everything for admins. What happens then is in functions/shared/bookcaseReports.ts.
import { bookcaseButton, decide, placeText } from '../shared/bookcaseReports.js';
import { normEmail } from '../shared/groups.js';
import { NO, YES } from './tasks.js';

const WORDS = {
  en: {
    gone: (place, reason) => `Someone says the one at "${place}" should come off the map: "${reason}".`,
    reasons: { gone: "it's gone", wrong_place: "it's in the wrong place on the map", not_public: "it isn't public", other: 'another reason' },
    advice: { remove: 'I think they\'re right.', keep: 'I think it should stay.', unsure: 'I can\'t tell.' },
    remove: 'Remove it?',
    photo: (place) => `Someone sent a photo of the one at "${place}".`,
    show: 'Show it on the map?',
    added: (place) => `Someone added one at "${place}".`,
    add: 'Put it on the map?',
    why: {
      no_answer: "I couldn't look at the photo.", unsure: "I can't tell whether it shows a street bookcase.", copied: "It doesn't look like a photo taken on the spot.",
      words: "What they typed doesn't look like a place.", no_location: "I don't know where the photo was taken.", far: 'The photo was taken somewhere else.', another: 'It looks like a different bookcase.', no_photo: 'There is no photo.', faces: 'I blurred the faces in the photo, but I may have missed one.',
    },
    done: { approved: { gone: '✓ It\'s off the map.', photo: '✓ The photo is on the map.', new: '✓ It\'s on the map.' }, declined: 'OK, I left the map as it was.' },
    already: 'That one is already decided. You can change it on the admin page.',
    missing: 'I can\'t find that one anymore.',
    failed: 'Sorry, that didn\'t work. Please try it on the admin page.',
  },
  he: {
    gone: (place, reason) => `קיבלנו בקשה להוריד מהמפה את הספרייה "${place}": "${reason}".`,
    reasons: { gone: 'היא כבר לא שם', wrong_place: 'היא במקום הלא נכון במפה', not_public: 'היא לא ציבורית', other: 'סיבה אחרת' },
    advice: { remove: 'נראה לי שזה נכון.', keep: 'נראה לי שכדאי להשאיר אותה.', unsure: 'אני לא בטוח.' },
    remove: 'להוריד אותה?',
    photo: (place) => `קיבלנו תמונה של הספרייה "${place}".`,
    show: 'להציג אותה במפה?',
    added: (place) => `קיבלנו ספריית רחוב חדשה: "${place}".`,
    add: 'להוסיף אותה למפה?',
    why: {
      no_answer: 'לא הצלחתי לבדוק את התמונה.', unsure: 'אני לא בטוח שרואים בה ספריית רחוב.', copied: 'זה לא נראה כמו תמונה שצולמה במקום.',
      words: 'מה שנכתב לא נראה כמו מקום.', no_location: 'אני לא יודע איפה התמונה צולמה.', far: 'התמונה צולמה במקום אחר.', another: 'זאת נראית ספרייה אחרת.', no_photo: 'אין תמונה.', faces: 'טשטשתי את הפנים בתמונה, אבל אולי פספסתי מישהו.',
    },
    done: { approved: { gone: '✓ היא ירדה מהמפה.', photo: '✓ התמונה במפה.', new: '✓ היא במפה.' }, declined: 'בסדר, השארתי את המפה כמו שהיא.' },
    already: 'כבר יש החלטה על זה. אפשר לשנות אותה בדף הניהול.',
    missing: 'אני לא מוצא את זה יותר.',
    failed: 'סליחה, זה לא הצליח. אפשר לנסות בדף הניהול.',
  },
};
const words = (lang) => WORDS[lang] || WORDS.en;

// The question, as one paragraph.
export function askAbout(report, about, lang) {
  const w = words(lang);
  const place = placeText(about, lang).slice(0, 120);
  const v = report.verdict || {};
  if (report.kind === 'gone') {
    const [code, ...note] = String(report.reason || '').split(': ');
    const said = note.join(': ').slice(0, 200) || w.reasons[code] || w.reasons.other;
    return [w.gone(place, said), w.advice[v.advice], w.remove].filter(Boolean).join(' ');
  }
  return [report.kind === 'new' ? w.added(place) : w.photo(place), w.why[v.result], report.kind === 'new' ? w.add : w.show].filter(Boolean).join(' ');
}

// The one a typed "yes" is about: the last thing Dewey sent this admin, when they haven't written
// to him since.
async function openAsk(entities, user) {
  const mine = { user_email: normEmail(user.email) };
  const [[last], [wrote]] = await Promise.all([
    entities.WhatsappAlert.filter(mine, '-created_date', 1), entities.DeweyEvent.filter(mine, '-created_date', 1),
  ]);
  if (last?.kind !== 'bookcase_ask' || (wrote && new Date(wrote.created_date) > new Date(last.created_date))) return null;
  return last.id.split(':')[1];
}

// A tap on yes or no, or the word typed right after the question. Null for anything else.
export async function answerToBookcase(user, lang, text, payload, entities, storage) {
  if (user?.role !== 'admin') return null;
  const tapped = bookcaseButton(payload);
  const t = String(text || '').trim();
  const answer = tapped?.answer || (payload ? null : YES.test(t) ? 'yes' : NO.test(t) ? 'no' : null);
  if (!answer) return null;
  const id = tapped?.id || await openAsk(entities, user);
  if (!id) return null;
  const w = words(lang);
  const [report] = await entities.BookcaseReport.filter({ id });
  if (!report) return w.missing;
  if (report.status !== 'waiting') return w.already;
  try {
    const done = await decide(entities, storage, id, answer === 'yes' ? 'approved' : 'declined', user.id);
    return done === 'approved' ? w.done.approved[report.kind] : done === 'declined' ? w.done.declined : w.already;
  } catch (e) {
    console.error('bookcase answer', e.message);
    return w.failed;
  }
}
