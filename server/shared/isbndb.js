const isGarbled = (s) => {
  if (!s) return false;
  const nonAscii = Array.from(s).filter((c) => (c.codePointAt(0) || 0) > 127).length;
  return nonAscii > 2;
};
const cleanText = (raw) => (raw || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
const pickTitle = (book) => {
  for (const candidate of [book.title_long, book.title]) {
    if (candidate && !isGarbled(candidate)) return candidate;
  }
  return book.title || "";
};
const mapBook = (book) => ({
  title: pickTitle(book),
  author: book.authors?.[0] || "",
  description: cleanText(book.synopsis || book.overview || ""),
  cover_image: book.image || "",
  published_year: book.date_published?.slice(0, 4) || "",
  publisher: book.publisher || "",
  pages: book.pages || null,
  language: book.language || "",
  subjects: book.subjects || [],
  isbn10: book.isbn || "",
  isbn13: book.isbn13 || "",
  edition: book.edition || "",
  binding: book.binding || ""
});
export {
  cleanText,
  isGarbled,
  mapBook,
  pickTitle
};
