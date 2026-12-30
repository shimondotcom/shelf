// Dewey's questions in bold (*like this* in WhatsApp), so they aren't lost in the text (Shimon, 30 December
// 2026: "you got to bold the questions that you ask people"). Done as a reply goes out, so what's saved, the
// tests and the translations stay plain.
//
// A sentence that ends in a question mark. Not in a message to forward, a line of a list, a sentence that says
// something was done (its question mark is part of a title), or one with a link or a star of its own.
const SENTENCES = /(?<=[.!?؟।…])\s+|(?<=[。！？])/;
const NOT = /^[✓•(]|https?:|[*_~`]/;
const LONGEST = 200;

const boldLine = (line) => {
  if (!/[?؟？]/.test(line) || /^\s*(?:\d+[.)]|•|\()/.test(line)) return line;
  let at = 0;
  return line.split(SENTENCES).map((s) => {
    const start = line.indexOf(s, at);
    const gap = line.slice(at, start);
    at = start + s.length;
    if (!/[?؟？]$/.test(s) || s.length > LONGEST || NOT.test(s)) return gap + s;
    // WhatsApp needs a space around it, which Chinese has none of. An emoji in front stays outside.
    const [, lead, words] = s.match(/^((?:[\p{Extended_Pictographic}\u200d\ufe0f]+\s*)*)(.*)$/u);
    const before = start && !gap ? ' ' : '';
    const after = at < line.length && !/\s/.test(line[at]) ? ' ' : '';
    return words ? `${gap}${before}${lead}*${words}*${after}` : gap + s;
  }).join('') + line.slice(at);
};
export const boldQuestions = (text) => (text.includes('/join/') ? text : text.split('\n').map(boldLine).join('\n'));

export const boldReplies = (replies) => replies.map((r) => (typeof r === 'string' ? boldQuestions(r) : r?.text && !r.template ? { ...r, text: boldQuestions(r.text) } : r));
