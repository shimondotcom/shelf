// Shelf is for people 18 and over (the Terms say so). Nobody is asked their age: when
// someone says they're younger, Dewey asks them to get a parent, and from then on answers
// nothing else and keeps nothing they write, until they say they're an adult after all.
// The chat is marked `underage` in dewey_events, without their words, so a person at Shelf
// can look at the account. The model catches other ways to say it (interpret.js).
import { say } from './lang.js';

const HI = String.raw`^(?:(?:hi|hey|hello)(?: dewey)?[\s,.!]*|(?:היי|שלום)(?: דיואי)?[\s,.!]*)?`;
const YEARS = new RegExp(String.raw`${HI}(?:i(?:'?m| am) (?:only |just )?(\d{1,2})[ -]?(?:years?[ -]old|yrs? old|y\/?o)(?![\p{L}])|אני (?:רק )?(?:בן|בת) (\d{1,2})(?![\d\p{L}]))`, 'iu');
const BARE = new RegExp(String.raw`${HI}i(?:'?m| am) (?:only |just )?(\d{1,2})[\s.!]*$`, 'iu');
const CHILD = new RegExp(String.raw`${HI}(?:i(?:'?m| am) (?:only |just )?a (?:(?:little|small) )?(?:kid|child)|אני (?:רק )?(?:ילד|ילדה))[\s.!]*$`, 'iu');

const clean = (text) => String(text || '').trim().replace(/’/g, "'");
const young = (n) => Number(n) >= 4 && Number(n) < 18;

// inBook: he and they were just talking about a page, so a bare "I'm 12" is one.
export function saysUnderage(text, { inBook = false } = {}) {
  const t = clean(text);
  const years = t.match(YEARS);
  if (years) return young(years[1] || years[2]);
  const bare = inBook ? null : t.match(BARE);
  return bare ? young(bare[1]) : CHILD.test(t);
}

// Only read after Dewey took someone for a child: "I'm 40", "I'm an adult", "it's my son who is 9".
const ADULT_AGE = /(?:i'?m|i am|אני (?:בן|בת)|tengo|j'ai|ich bin|tenho|عمري|मैं|我)\s*(?:今年)?\s*(?:1[89]|[2-9]\d)(?!\d)/iu;
const ADULT = /adult|erwachsen|grown[ -]?up|מבוגר|בוגר|بالغ|वयस्क|成年|\bmy (?:son|daughter|kid|child)|הבן שלי|הבת שלי/iu;
const NOT = /\b(?:not|no|nicht|pas|não|isn't|kein)\b|(?<!\p{L})לא(?!\p{L})|لست|नहीं|未成年|不是/iu;
export function saysAdult(text) {
  const t = clean(text).replace(/^(?:no[\s,.!]+|לא[,.!]+\s*)/i, ''); // "No, I'm an adult"
  return ADULT_AGE.test(t) || (ADULT.test(t) && !NOT.test(t));
}

export const forAdults = (lang) => say(lang, "Shelf is for people 18 and over, so I can't help you myself. Ask your parent to write to me, and we'll find you a good book together 📚");
export const sorryAdult = (lang) => say(lang, 'Sorry, I misunderstood. How can I help?');
