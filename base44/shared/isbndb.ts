// Shared helpers for normalizing ISBNdb book records into our app's shape.
// Used by both the single lookup (lookupBook) and the bulk lookup (bulkLookupBooks).

export const isGarbled = (s: string) => {
  if (!s) return false;
  const nonAscii = Array.from(s).filter((c) => (c.codePointAt(0) || 0) > 127).length;
  return nonAscii > 2;
};

export const cleanText = (raw: string) =>
  (raw || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

export const pickTitle = (book: any) => {
  for (const candidate of [book.title_long, book.title]) {
    if (candidate && !isGarbled(candidate)) return candidate;
  }
  return book.title || '';
};

// Maps a raw ISBNdb book object into the normalized shape the app expects.
export const mapBook = (book: any) => ({
  title: pickTitle(book),
  author: book.authors?.[0] || '',
  description: cleanText(book.synopsis || book.overview || ''),
  cover_image: book.image || '',
  published_year: book.date_published?.slice(0, 4) || '',
  publisher: book.publisher || '',
  pages: book.pages || null,
  language: book.language || '',
  subjects: book.subjects || [],
  isbn10: book.isbn || '',
  isbn13: book.isbn13 || '',
  edition: book.edition || '',
  binding: book.binding || '',
});