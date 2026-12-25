// "The book about, like, letters from the Rebbe or something": which of the books their friends
// and groups can lend is it? Asked when nothing has the title they gave, because people
// misremember titles or describe books. It compares words only, and sends nothing to the model.

const stems = (text) => new Set((String(text || '').toLowerCase().normalize('NFKC').match(/\p{Script=Han}{2}|[^\P{L}\p{Script=Han}]{4,}/gu) || []).map((w) => w.slice(0, 6)));
const PLAIN = stems(`about book books borrow called could does find friend friends from have into know like looking maybe more much named please read remember
  some somebody someone something somewhere that their them then there these they think this title want wanna what when where which with would your written author novel story`);

// Catalogues often run the subtitle on without a colon: "Letters for Life Guidance for Emotional
// Wellness from the …". Cut at a whole word, and not after a "from the".
const short = (title) => {
  const main = title.split(':')[0].trim();
  return main.length <= 60 ? main : main.slice(0, 60).replace(/\s+\S*$/, '').replace(/(?:\s+(?:a|an|and|by|for|from|in|of|on|or|the|to|with))+$/i, '');
};

// -> the books that share at least two telling words with what they said, best first, at most 3,
// each with `name`, a short title. Copies of the same book count once: the first in the list.
export function matchBooks(words, { title = '', author = '' }, books) {
  const asked = [...stems(`${words} ${title} ${author}`)].filter((w) => !PLAIN.has(w));
  const unique = [...new Map(books.map((b) => [`${b.title}|${b.author}`.toLowerCase(), b]).reverse()).values()].reverse();
  const scored = unique.map((b) => {
    const has = stems(`${b.title} ${b.author}`);
    return { b, score: asked.filter((w) => has.has(w)).length };
  }).filter((x) => x.score >= 2);
  const best = Math.max(...scored.map((x) => x.score));
  return scored.filter((x) => x.score === best).slice(0, 3).map(({ b }) => ({ ...b, name: short(b.title) }));
}
