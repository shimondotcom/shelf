import { api } from "@/api/client";

// A book by its id or its sticker's code, with its library. Your own come straight from the
// database; other people's through a function that leaves out private details.
export async function findBook(code) {
  const { Book, Library } = api.entities;
  const book = (await Book.filter({ qr_code_id: code }))[0] || (await Book.filter({ id: code }))[0];
  const library = book && (await Library.filter({ id: book.library_id }))[0];
  if (book && library) return { book, library };
  try {
    const { data } = await api.functions.invoke("getBook", { book_id: code });
    return { book: data.book, library: data.library };
  } catch (e) {
    if (e.status !== 401) throw e;
    return { book: null, library: null };
  }
}
