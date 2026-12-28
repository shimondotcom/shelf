// "How many stars would you give Dana?", asked once when a book comes back: in the answer to
// whoever told Dewey about it (tasks.js), else by sendRatingAsks. The other person sees the
// rating, so a number counts only when it can't be about something else.
//
// state.rate = { loan_id, about: 'borrower' | 'lender', who, title, at, last, done }
//   last: nothing else was said or asked since. done: they answered, and may still correct it.
//
// deps.rate(user, loan_id, about, rating) saves it (submitReview checks that they were in the loan).
import { say } from './lang.js';
import { NO } from './tasks.js';

const MINUTE = 60 * 1000;
const WAITS = 7 * 24 * 60 * MINUTE;
const FIXES = 10 * MINUTE;

export const rateQuestion = (lang, { about, who }) => {
  const name = say(lang, who);
  return about === 'borrower'
    ? say(lang, 'How many stars would you give {name} as a borrower? Reply with a number from 1 to 5. {name} will see your rating.', { name })
    : say(lang, 'How many stars would you give {name} as a lender? Reply with a number from 1 to 5. {name} will see your rating.', { name });
};

// The same for someone who didn't just talk about the book.
export const rateMessage = (lang, rate) => {
  const vars = { name: say(lang, rate.who), title: rate.title.split(':')[0].trim() };
  return `${rate.about === 'borrower' ? say(lang, '{name} returned your book {title}.', vars) : say(lang, 'You returned {title} to {name}.', vars)} ${rateQuestion(lang, rate)}`;
};

// Said in a voice message, mostly.
const WORDS = [
  'one|אחת|אחד|واحد|واحدة|una?|uno|une|eins?|एक|uma?|一', 'two|שתיים|שניים|اثنان|اثنين|dos|deux|zwei|दो|dois|duas|二|两',
  'three|שלוש|שלושה|ثلاثة|ثلاث|tres|trois|drei|तीन|três|三', 'four|ארבע|ארבעה|أربعة|أربع|cuatro|quatre|vier|चार|quatro|四',
  'five|חמש|חמישה|خمسة|خمس|cinco|cinq|fünf|पाँच|पांच|五',
].map((words) => new RegExp(`^(?:${words})$`, 'i'));
const STARS = '(?:stars?|כוכבים|כוכב|نجوم|نجمات|نجمة|estrellas?|étoiles?|sterne?|सितारे|सितारा|तारे|estrelas?|颗星|星|⭐|🌟)';
const OUT_OF = /\s*(?:\/|out of|מתוך|من|de|sur|von|में से)\s*5$/i;
const EXPLICIT = new RegExp(`\\s*${STARS}$`, 'iu');

// { rating }, { no: true }, or null when it's about something else.
export function readRate(said, { rate, hand, reading }, now = Date.now()) {
  if (!rate || now - rate.at > (rate.done ? FIXES : WAITS)) return null;
  // Asked later by another job (reading nudges, "did you get the book?").
  const last = rate.last && !(hand?.at > rate.at) && !(reading?.at > rate.at);
  const t = String(said || '').replace(/\uFE0F/g, '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966).replace(/[\s.!]+$/, '').trim();
  if (/^(?:⭐|🌟){1,5}$/u.test(t)) return !rate.done || last ? { rating: [...t].length } : null;
  const plain = t.replace(OUT_OF, '').replace(EXPLICIT, '').trim();
  const rating = /^[1-5]$/.test(plain) ? Number(plain) : WORDS.findIndex((w) => w.test(plain)) + 1;
  if (rating && (last || (plain !== t && !rate.done))) return { rating };
  return last && !rate.done && NO.test(t) ? { no: true } : null;
}

export async function answerRate(user, { rating, no }, deps, state) {
  const { rate } = state;
  if (no) return { kind: 'rating', state: { ...state, rate: null }, replies: [say(user.lang, 'No problem!')] };
  try {
    await deps.rate(user, rate.loan_id, rate.about, rating);
  } catch (e) {
    console.error('agent rating', e.message);
    return { kind: 'rating', state, replies: [say(user.lang, "Sorry, that didn't work. Try again in a minute.")] };
  }
  return {
    kind: 'rating', state: { ...state, rate: { ...rate, at: Date.now(), last: true, done: true } },
    replies: [say(user.lang, '✓ Saved: {rating} out of 5 for {name}. Thank you!', { rating, name: say(user.lang, rate.who) })],
  };
}
