import { createClientFromRequest } from '../server/client.js';
import { wants } from "./shared/wants.ts";
import { normEmail } from "./shared/groups.ts";

// The signed-in person's "Want to read" list: books they starred, and ones they asked Dewey to
// look out for (server/agent/wishes.js). Only they see it: owners aren't told who starred a book.
// {} -> { wishes } | { book_id, want } stars a book or takes the star off | { id, want: false }
// takes off one that nobody they know has. Every answer has the whole list.
const MAX = 500;

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, id, want } = await req.json();
    const { Book, BookWish } = api.asServiceRole.entities;
    const email = normEmail(user.email);
    let wishes = await BookWish.filter({ user_email: email }, '-created_date', MAX);

    if (book_id) {
      const [book] = await Book.filter({ id: String(book_id) }, null, 1);
      const hits = wishes.filter((w) => (book ? wants(w, book) : w.book_id === String(book_id)));
      if (want) {
        if (!book || book.status === 'personal') return Response.json({ error: 'Book not found' }, { status: 404 });
        // found_at: they can see that this one is free, so there's nothing to tell them.
        // Without it, the daily job says when it is (sendWishAlerts).
        const found_at = book.status === 'available' ? new Date().toISOString() : null;
        if (hits.length) {
          await Promise.all(hits.map((w) => BookWish.update(w.id, { starred: true, found_at })));
        } else {
          if (wishes.length >= MAX) return Response.json({ error: 'Too many books' }, { status: 400 });
          const made = await BookWish.create({ user_email: email, book_id: book.id, title: String(book.title).slice(0, 200), author: String(book.author || '').slice(0, 200), found_at, starred: true });
          wishes = [made, ...wishes];
        }
      } else {
        await Promise.all(hits.map((w) => BookWish.delete(w.id)));
        wishes = wishes.filter((w) => !hits.includes(w));
      }
    } else if (id && want === false) {
      const wish = wishes.find((w) => w.id === id);
      if (wish) await BookWish.delete(wish.id);
      wishes = wishes.filter((w) => w !== wish);
    }

    return Response.json({ wishes: wishes.map((w) => ({ id: w.id, title: w.title, author: w.author || '', book_id: w.book_id || null })) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
