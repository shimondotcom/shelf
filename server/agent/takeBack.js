// "Not that one", "undo", "I didn't mean to add the second one": taking back books that were
// just added, from a photo or by title. This file only reads the words; tasks.js asks first.
//
// Ordinary sentences and the other languages are read by the model instead (`remove` in
// interpret.js, with the places in `which`).
import { saysAll } from './handover.js';

const PLACES = [
  /^(?:first|1st|ה?ראשו(?:ן|נה))$/, /^(?:second|2nd|ה?שניי?ה?)$/, /^(?:third|3rd|ה?שלישית?)$/, /^(?:fourth|4th|ה?רביעית?)$/, /^(?:fifth|5th|ה?חמישית?)$/,
  /^(?:sixth|6th|ה?שישית?)$/, /^(?:seventh|7th|ה?שביעית?)$/, /^(?:eighth|8th|ה?שמינית?)$/, /^(?:ninth|9th|ה?תשיעית?)$/, /^(?:tenth|10th|ה?עשירית?)$/,
];
const SMALL = /^(?:the|and|also|books?|ones?|numbers?|no\.?|y|et|und|e|و|और|和|את|ואת|הספר(?:ים)?|מספר)$/;
const ONE = /^(?:it|this|that|(?:that|this|the)(?: new)? (?:one|book)|(?:את )?(?:זה|אותו|אותה|(?:ה)?ספר(?: הזה)?))$/;
const MANY = /^(?:them|those|these|(?:those|these) (?:ones|books|two)|the books|everything|(?:את )?(?:אותם|אלה|אלו|הספרים(?: האלה)?|הכול|הכל))$/;

// Which of the listed books: { all }, { one } (not said which), { which: [2, -1] } (-1 is the
// last), or null when it's about something else, such as a title.
export function readWhich(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t || ONE.test(t)) return t ? { one: true } : null;
  if (MANY.test(t) || (t.split(/\s+/).length <= 4 && saysAll(t))) return { all: true };
  const which = [];
  for (const w of t.replace(/#/g, '').split(/[\s,&،、]+/).filter(Boolean)) {
    const place = PLACES.findIndex((p) => p.test(w) || p.test(w.replace(/^ו/, '')));
    if (/^\d{1,2}$/.test(w)) which.push(Number(w));
    else if (place >= 0) which.push(place + 1);
    else if (/^(?:last|ה?אחרו(?:ן|נה))$/.test(w)) which.push(-1);
    else if (!SMALL.test(w)) return null;
  }
  return which.length ? { which } : null;
}

const START = /^(?:(?:(?:no+|nope|oops|sorry|wait|hey|dewey|actually|please|אופס|סליחה|רגע)[\s,.!]+|לא[,.!]+\s*)(?!\d))+/;
const END = /(?:[\s,]+(?:please|thanks|sorry|again|by mistake|by accident|בבקשה|בטעות)|\s+(?:off|out|back|from|on|to|in)(?: (?:of )?(?:my|the) (?:shelf|list|library|books))?|\s+(?:there|מהמדף|למדף)(?: שלי)?)+$/;
const DELETE = /^(?:undo|delete|remove|erase|take (?:off|out|back)|take|get rid of|(?:don['’]?t|do not) (?:add|keep|want)|(?:תמחקי?|תמחקו|מחקי?|למחוק|תבטלי?|בטלי?|לבטל|ביטול|תסירי?|תסירו|הסירו|להסיר|תורידי?|תורידו|להוריד|אל תוסיפי?|אל תוסיפו))(?:\s+|$)(.*)$/;
const NOT = /^(?:not|no|skip|לא(?: את)?)\s+(.+)$/;
const MEANT = /^(?:i )?(?:(?:didn['’]?t|did not|don['’]?t|do not|never) (?:mean(?:t)?|want(?:ed)?|intend(?:ed)?)(?: to)?(?: (?:add|lend|put|include|send|have|list|share))?|לא (?:התכוונתי|רציתי)(?: (?:להוסיף|לשלוח|להשאיל))?)(?:\s+(.*))?$/;
const MISTAKE = /^(?:i (?:added|sent|put) )?(.*?)\s*(?:(?:was|is|were) )?(?:(?:added )?(?:by|a) (?:mistake|accident)|an accident|זו הייתה טעות|בטעות)$/;

// { all } / { one } / { which }, and clear: true when it can't be an answer about the books in
// the photo he still asks about. Null when it says something else.
export function readTakeBack(text) {
  const t = String(text || '').trim().toLowerCase().replace(/[\s.!]+$/, '');
  if (!t || t.length > 80 || /[?？؟]/.test(t)) return null;
  const said = t.replace(START, '');
  const what = (s) => { const w = (s || '').replace(END, '').replace(/^(?:off|out|back)\s+/, '').trim(); return w ? readWhich(w) : { one: true }; };
  let m;
  if ((m = said.match(MISTAKE)) || (m = said.match(MEANT))) { const w = what(m[1]); return w && { ...w, clear: true }; }
  if ((m = said.match(DELETE))) { const w = what(m[1]); return w && { ...w, clear: /^undo$/.test(said) }; }
  // "Not it" is about what he recognised, not about the shelf (feedback.js).
  if ((m = said.match(NOT)) && !/^(?:it|this|that|זה|את זה)$/.test(m[1])) return what(m[1]);
  return null;
}

// The books they mean, by their number on the list he sent (n, shelfPhoto.js) or their place, or null when they have to say which.
export function pickThese(said, books) {
  if (said?.all || (said?.one && books.length === 1)) return books;
  const chosen = (said?.which || []).map((n) => (n < 0 ? books.at(n) : books[0]?.n ? books.find((b) => b.n === n) : books[n - 1]));
  return chosen.length && chosen.every(Boolean) ? books.filter((b) => chosen.includes(b)) : null;
}
