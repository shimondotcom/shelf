const isGarbled = (s) => {
  if (!s) return false;
  const nonAscii = Array.from(s).filter((c) => (c.codePointAt(0) || 0) > 127).length;
  return nonAscii > 2;
};
const cleanText = (raw) => (raw || "").replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\n{3,}/g, "\n\n").trim();
const pickTitle = (book) => {
  for (const candidate of [book.title_long, book.title]) {
    if (candidate && !isGarbled(candidate)) return candidate;
  }
  return book.title || "";
};
const SMALL = /^(?:ibn|ben|bin|bar|al|de|da|di|del|della|la|le|du|van|von|der|den|of|and|the|y|e)$/i;
const personName = (raw) => {
  const name = String(raw || "").replace(new RegExp("(\\p{L}{3,})\\. (?=\\p{L})", "gu"), (m, w) => /^(?:prof|chas|geo|wm|mrs|rev)$/i.test(w) ? m : `${w} `).trim();
  if (!new RegExp("\\p{Lu}{5}", "u").test(name) || new RegExp("\\p{Ll}", "u").test(name)) return name;
  return name.split(" ").map((word, i) => {
    if (i && SMALL.test(word)) return word.toLowerCase();
    if (new RegExp("\\p{L}\\.", "u").test(word) && !new RegExp("\\p{L}{2}", "u").test(word)) return word;
    if (new RegExp("^\\p{L}{2,3}$", "u").test(word) && !/[AEIOUY]/.test(word)) return word;
    return word.toLowerCase().replace(new RegExp("(^|[-'\u2019(])(mc(?=\\p{L}{3}))?(\\p{L})", "gu"), (_, before, mc, c) => before + (mc ? "Mc" : "") + c.toUpperCase());
  }).join(" ");
};
const mapBook = (book) => ({
  title: pickTitle(book),
  author: personName(book.authors?.[0] || ""),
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
const OL = "https://openlibrary.org";
const OL_HEADERS = { "User-Agent": "Shelf (open-source book lending app)" };
const pickIsbn13 = (list = []) => list.find((i) => /^\d{13}$/.test(i)) || "";
const pickIsbn10 = (list = []) => list.find((i) => /^\d{9}[\dXx]$/.test(i)) || "";
const fromOpenLibraryDoc = (d) => ({
  title: d.title || "",
  authors: d.author_name || [],
  synopsis: "",
  image: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : "",
  date_published: d.first_publish_year ? String(d.first_publish_year) : "",
  publisher: (d.publisher || [])[0] || "",
  pages: d.number_of_pages_median || null,
  language: (d.language || [])[0] || "",
  subjects: (d.subject || []).slice(0, 10),
  isbn: pickIsbn10(d.isbn),
  isbn13: pickIsbn13(d.isbn)
});
async function openLibrarySearch(query, size) {
  const fields = "title,author_name,first_publish_year,isbn,cover_i,publisher,number_of_pages_median,subject,language";
  const res = await fetch(`${OL}/search.json?q=${encodeURIComponent(query)}&limit=${size}&fields=${fields}`, { headers: OL_HEADERS, signal: AbortSignal.timeout(1e4) });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.docs || []).map(fromOpenLibraryDoc);
}
async function openLibraryByIsbn(isbn) {
  const res = await fetch(`${OL}/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, { headers: OL_HEADERS, signal: AbortSignal.timeout(8e3) });
  if (!res.ok) return null;
  const b = (await res.json())[`ISBN:${isbn}`];
  if (!b) return null;
  const ids = b.identifiers || {};
  return {
    title: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title || "",
    authors: (b.authors || []).map((a) => a.name),
    synopsis: typeof b.notes === "string" ? b.notes : "",
    image: b.cover?.large || b.cover?.medium || "",
    date_published: (String(b.publish_date || "").match(/\d{4}/) || [""])[0],
    publisher: b.publishers?.[0]?.name || "",
    pages: b.number_of_pages || null,
    language: "",
    subjects: (b.subjects || []).slice(0, 10).map((s) => s.name),
    isbn: ids.isbn_10?.[0] || (isbn.length === 10 ? isbn : ""),
    isbn13: ids.isbn_13?.[0] || (isbn.length === 13 ? isbn : "")
  };
}
async function askIsbndb(apiKey, path) {
  const ask = () => fetch(`https://api2.isbndb.com/${path}`, {
    headers: { "Authorization": apiKey, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(1e4)
  });
  let res = await ask();
  for (let i = 1; res.status === 429 && i <= 4; i++) {
    await new Promise((r) => {
      setTimeout(r, i * 1e3 + Math.random() * 1500);
    });
    res = await ask();
  }
  return res;
}
async function searchBooks(apiKey, query, size = 5) {
  if (!apiKey) return openLibrarySearch(query, size);
  const res = await askIsbndb(apiKey, `books/${encodeURIComponent(query)}?page=1&pageSize=${size}`);
  if (res.status === 429) return openLibrarySearch(query, size).catch(() => []);
  if (!res.ok) return [];
  const data = await res.json();
  return data.books || [];
}
async function bookByIsbn(apiKey, isbn) {
  if (!apiKey) return openLibraryByIsbn(isbn);
  const res = await askIsbndb(apiKey, `book/${isbn}`);
  const book = res.ok ? (await res.json()).book : null;
  if (book) return book;
  const other = await openLibraryByIsbn(isbn).catch((e) => {
    console.error("open library", e.message);
    return null;
  });
  if (!other && !res.ok && res.status !== 404) throw new Error(`ISBNdb error: ${res.status}`);
  return other;
}
async function listPrice(apiKey, isbn) {
  const res = await askIsbndb(apiKey, `book/${isbn}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ISBNdb error: ${res.status}`);
  const price = Number(String((await res.json()).book?.msrp ?? "").replace(/[^\d.]/g, ""));
  return price > 0 ? price : null;
}
export {
  bookByIsbn,
  cleanText,
  isGarbled,
  listPrice,
  mapBook,
  personName,
  pickTitle,
  searchBooks
};
