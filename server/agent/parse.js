// Turns a texted reply into actions on the pending "not sure about these" list.
//
// Understands, case-insensitively, separated by commas, semicolons or new lines:
//   yes / y / all / ok / add them      -> add every remaining guess
//   no / none / skip all / nope        -> drop every remaining guess
//   skip 2 / no 2 3 / drop 1 and 3     -> drop those numbers
//   add 1 / yes 1, 3 / keep 2          -> add those numbers
//   2 The Overstory / 2: Piranesi      -> number 2 is actually that title
//
// Returns { actions: [...], understood: boolean }. Action kinds:
//   { kind: 'accept', n } | { kind: 'reject', n } | { kind: 'correct', n, text }
//   { kind: 'accept_rest' } | { kind: 'reject_rest' }

const YES = /^(y|ya|yes|yep|yeah|yup|ok|okay|sure|all|add|add all|add them|add them all|yes all|all of them|correct|looks good|lgtm|👍)[.!]*$/;
const NO = /^(n|no|nope|none|skip|skip all|skip them|no thanks|drop all|none of them|neither)[.!]*$/;
const NUMS = String.raw`((?:\d+\s*(?:,|and|&)?\s*)+)`;
const REJECT_NUMS = new RegExp(String.raw`^(?:skip|no|drop|remove|not|delete|x)\s*#?` + NUMS + '$');
const ACCEPT_NUMS = new RegExp(String.raw`^(?:add|yes|keep|y|ok)\s*#?` + NUMS + '$');
const CORRECT = /^#?(\d+)\s*(?:[:.)=-]|is|should be|->)?\s+(.{2,})$/i;
const BARE_NUMS = new RegExp('^#?' + NUMS + '$');

const numbers = (s) => (s.match(/\d+/g) || []).map(Number);

export function parseConfirmation(text, pendingCount) {
  const raw = String(text || '').trim();
  const valid = (n) => n >= 1 && n <= pendingCount;
  const actions = [];
  const originals = raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  const segments = originals.map((s) => s.toLowerCase());
  let understood = segments.length > 0;
  let lastKind = 'accept'; // "skip 1, 3": a bare number continues the previous command

  segments.forEach((seg, i) => {
    let m;
    if (YES.test(seg)) actions.push({ kind: 'accept_rest' });
    else if (NO.test(seg)) actions.push({ kind: 'reject_rest' });
    else if ((m = seg.match(REJECT_NUMS))) { lastKind = 'reject'; numbers(m[1]).filter(valid).forEach((n) => actions.push({ kind: 'reject', n })); }
    else if ((m = seg.match(ACCEPT_NUMS))) { lastKind = 'accept'; numbers(m[1]).filter(valid).forEach((n) => actions.push({ kind: 'accept', n })); }
    else if ((m = seg.match(BARE_NUMS))) numbers(m[1]).filter(valid).forEach((n) => actions.push({ kind: lastKind, n }));
    else if ((m = originals[i].match(CORRECT)) && valid(Number(m[1]))) {
      actions.push({ kind: 'correct', n: Number(m[1]), text: m[2].trim() });
    } else understood = false;
  });

  return { actions, understood: understood && actions.length > 0 };
}
