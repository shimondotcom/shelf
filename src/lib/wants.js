// "Want to read": the books someone starred, and the ones they asked Dewey to look out for
// (book_wishes). What they want is the title, so every copy of it they can see has the star.
// Shared by the browser and functions/wantToRead.ts.

const clean = (text) => String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const main = (title) => clean(String(title || "").split(/[:(]/)[0]) || clean(title);

function sameAuthor(a, b) {
  const [x, y] = [clean(a).split(" "), clean(b).split(" ")];
  return !x[0] || !y[0] || x.includes(y.at(-1)) || y.includes(x.at(-1));
}

// "Sapiens" is "Sapiens: A Brief History", but two books with different subtitles aren't the same.
function sameTitle(a, b) {
  const [x, y] = [clean(a), clean(b)];
  return !!x && (x === y || x === main(b) || y === main(a));
}

export const wants = (wish, book) => (!!wish.book_id && wish.book_id === book.id)
  || (sameTitle(wish.title, book.title) && sameAuthor(wish.author, book.author));

// Which of the books are on the list, and what's on it that none of them is.
export function sortWants(wishes, books) {
  const ids = new Set();
  const missing = [];
  const byTitle = new Map();
  const byId = new Map(books.map((b) => [b.id, b]));
  for (const b of books) byTitle.set(main(b.title), [...(byTitle.get(main(b.title)) || []), b]);
  for (const wish of wishes) {
    const copies = [byId.get(wish.book_id), ...(byTitle.get(main(wish.title)) || [])].filter((b) => b && wants(wish, b));
    copies.forEach((b) => ids.add(b.id));
    if (!copies.length) missing.push(wish);
  }
  return { ids, missing };
}
