// Real implementations of the conversation's dependencies, backed by Supabase and
// the existing Shelf functions (bulkLookupBooks, createBook).
import { toIsbn13 } from './isbn.js';
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction, setRegistry } from '../client.js';
import { handlers } from '../registry.js';
import { randomUUID } from 'node:crypto';
import { findIsbnBarcodes, findQrCodes } from './barcodes.js';
import { readSticker } from './street.js';
import { identifyBooks, crop, annotate, toJpeg } from './vision.js';
import { interpretReply, interpretShelf, classifyMessage } from './interpret.js';
import { titlesAgree, isOnShelf } from './conversation.js';
import { household, openRequestsFor, shelfBooks } from '../shared/household.js';
import { NO_ANSWER_DAYS, saidNoBooks } from '../shared/shareFirst.js';
import { leftUnanswered } from '../shared/borrowRequests.js';
import { findCover, frontCover } from './covers.js';
import { invokeLLM, transcribeAudio } from '../llm.js';
import { interpretFix } from './bookFix.js';
import { LOOK_AGAIN, forgetGuess } from './bookDetails.js';
import { usePhotoScans } from '../shared/plans.js';
import { inviteDeps } from './inviteDeps.js';
import { taskDeps } from './taskDeps.js';
import { accountDeps } from './accountDeps.js';
import { readingDeps } from './readingDeps.js';
import { explain } from './explain.js';
import { readIdea } from './ideas.js';
import { setWeeklyList } from './newBooks.js';
import { converse } from './chat.js';
import { countryFor, searchPrices } from './prices.js';
import { searchBestsellers } from './popular.js';
import { mostBorrowed } from '../shared/popular.js';
import { pickBooks } from './recommend.js';
import { matchBooks } from './match.js';
import { pickNext } from './suggest.js';
import { inCatalogue, searchBeyond } from './beyond.js';
import { byTitle } from './tasks.js';
import { loanHistory, pastLoans } from '../shared/history.js';
import { learnRow, scrub } from './learn.js';
import { REMEMBERED } from './memory.js';
import { forgetMissed, missedNews } from '../shared/newBooks.js';
import { ownPlace, saveArea } from '../shared/area.js';
import { bookByIsbn, listPrice, mapBook } from '../shared/isbndb.js';
import { allBookcases } from '../shared/bookcases.js';
import { findSticker, left, putIn, StickerError, taken } from '../shared/stickers.js';
import { tellWishers } from '../shared/streetWishes.js';
import { isBlankCover } from '../shared/blankCover.js';
import { homeShelf } from '../shared/homeShelf.js';
import { canReportDamage } from '../shared/damage.js';
import { currencyFor, depositsEnabled, howKnown, money } from '../shared/deposits.js';
import { cardView, savedCard } from '../shared/savedCards.js';

setRegistry(handlers);
const db = createEntities(admin);
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// The digits that identify a phone number regardless of how it was typed: the last
// 9, which drops country codes and trunk zeros (Israel: 054-123-4567 and
// +972 54 123 4567; US: (555) 123-4567 and +1 555 123 4567).
export function phoneKey(raw) {
  const digits = String(raw || '').replace(/^whatsapp:/, '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

// The one web account whose profile has this number typed on it, if any. Typing a
// number proves nothing, so callers must ask before using it (see identity.js).
export async function findUserByTypedPhone(raw) {
  const key = phoneKey(raw);
  if (key.length < 7) return null;
  const { data, error } = await admin.from('users').select('*').not('phone_number', 'is', null).limit(5000);
  if (error) throw error;
  const rows = data.filter((u) => phoneKey(u.phone_number) === key && !u.disabled);
  if (rows.length !== 1) return null;
  const { extra, ...rest } = rows[0];
  return { ...(extra || {}), ...rest };
}

function toBookData(libraryId, b) {
  const data = {
    library_id: libraryId,
    title: b.title,
    author: b.author || undefined,
    description: b.description || undefined,
    cover_image: b.cover_image || undefined,
    published_year: b.published_year || undefined,
    publisher: b.publisher || undefined,
    pages: b.pages || undefined,
    language: b.language || undefined,
    subjects: b.subjects?.length ? b.subjects : undefined,
    edition: b.edition || undefined,
    binding: b.binding || undefined,
    isbn: b.isbn13 || b.isbn10 || undefined,
    status: 'available',
    qr_code_id: `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    added_via: b.added_via || 'agent_photo',
    needs_isbn: b.needs_isbn || undefined,
  };
  return data;
}

// Pictures Dewey makes go in the person's own folder, which is deleted with their account.
async function savePicture(user, jpeg, prefix = '') {
  const path = `agent/${user.id}/${prefix}${randomUUID()}.jpg`;
  const { error } = await admin.storage.from('covers').upload(path, jpeg, { contentType: 'image/jpeg' });
  if (error) throw error;
  return admin.storage.from('covers').getPublicUrl(path).data.publicUrl;
}

// Every book on friends' and groups' shelves and those of readers nearby, nearest first.
async function lendable(user) {
  const { data } = await invokeFunction('getFriendBooks', {}, { actorEmail: user.email });
  return (data?.books || []).map((b) => ({
    book_id: b.id, title: b.title, author: b.author || '', owner: b.ownerName || b.owner_name || 'A friend',
    source: b.source, group_name: b.group_name || '', group_id: b.group_id || '', status: b.status,
    area: b.area || '', near: !!b.near, ...(b.deposit && { deposit: b.deposit }), rank: b.near_rank ?? 0,
  })).sort((a, b) => a.rank - b.rank).map(({ rank, ...b }) => b);
}

// false when a sticker already took all it can in a day.
const enough = (work) => work().catch((e) => { if (e instanceof StickerError && e.status === 429) return false; throw e; });

export const shelfDeps = {
  ...inviteDeps(db),
  ...taskDeps(db),
  ...accountDeps(db),
  ...readingDeps,

  identify: (image) => identifyBooks(image),

  async lookup(queries, user) {
    const out = [];
    // bulkLookupBooks caps at 25 per call.
    for (let i = 0; i < queries.length; i += 25) {
      const { data } = await invokeFunction('bulkLookupBooks', { queries: queries.slice(i, i + 25) }, { actorEmail: user.email })
        .catch(() => ({ data: { results: [] } }));
      out.push(...(data?.results || []));
    }
    return queries.map((_, i) => out[i] || { found: false });
  },

  async lookupIsbn(isbns, user) {
    return Promise.all(isbns.map((isbn) =>
      invokeFunction('lookupBook', { isbn }, { actorEmail: user.email }).then((r) => r.data).catch(() => ({ found: false }))));
  },

  // A cover for a book the catalogue has no picture of: another edition's, or the front
  // cover from their photo of it (`image`, only when it shows this one book). '' when neither.
  async coverFor(user, book, image) {
    try {
      const found = await findCover(user, book, shelfDeps.lookup, isBlankCover);
      return found || !image ? found : await shelfDeps.photoCover(user, image);
    } catch (e) {
      console.error('agent coverFor', e.message);
      return '';
    }
  },

  // Only the front cover in this photo, cut out and saved, or '' when it can't be.
  async photoCover(user, image) {
    const jpeg = await frontCover(image.data);
    return jpeg ? savePicture(user, jpeg) : '';
  },

  // The catalogue's "Book cover not available" picture.
  blankCover: (url) => isBlankCover(url),

  setCover: (id, cover_image) => db.Book.update(id, { cover_image }),

  // So that sendCoverAsks doesn't ask about them again.
  coversAsked: (ids) => Promise.all(ids.map((id) => db.Book.update(id, { cover_asked: new Date().toISOString() })))
    .catch((e) => console.error('agent coversAsked', e.message)),

  // Their photo with the books we're asking about marked, as a public URL.
  async markPhoto(image, marks, user) {
    const jpeg = await annotate(image.data, marks);
    return savePicture(user, jpeg, 'marked-');
  },

  // One book cut out of the photo, to ask about it.
  cropCover: async (image, box, user) => savePicture(user, await crop(image.data, box, 800)),

  // A book added from its photo alone, now matched in the catalogue: fill it in.
  async updateBook(id, b) {
    const data = toBookData(null, b);
    if (await isBlankCover(data.cover_image)) delete data.cover_image;
    delete data.library_id; delete data.status; delete data.qr_code_id; delete data.added_via;
    for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
    // What was guessed about the edition goes (bookDetails.js); what's still missing is looked up again.
    // A guess that turned out right stays.
    const before = await db.Book.get(id);
    const guessed = data.isbn && toIsbn13(before.isbn) === toIsbn13(data.isbn) ? {} : forgetGuess(before);
    await db.Book.update(id, { ...guessed, ...data, needs_isbn: false, ...LOOK_AGAIN });
  },

  // A book on their shelf that was read wrong: what was found for the wrong one goes too.
  async fixBook(id, b) {
    const { library_id: _l, status: _s, qr_code_id: _q, added_via: _a, ...data } = toBookData(null, b);
    if (await isBlankCover(data.cover_image)) data.cover_image = undefined;
    for (const k of Object.keys(data)) if (data[k] === undefined) data[k] = null;
    await db.Book.update(id, { ...data, needs_isbn: !!b.needs_isbn, ...LOOK_AGAIN });
  },

  readFix: (text, fix) => interpretFix(text, fix, { llm: invokeLLM }),
  interpret: (text, pending, dupes) => interpretReply(text, pending, dupes),
  readShelf: (text, books, added) => interpretShelf(text, books, { added }),
  classify: (text, asked, talk, quote, checkin, added, wrong, photo) => classifyMessage(text, { asked, talk, quote, checkin, added, wrong, photo }),
  converse: (text, about) => converse(text, about),
  explain: (text, lang) => explain(text, lang),
  // "No more weekly list of new books" (newBooks.js).
  missedBooks: (user) => missedNews({ asServiceRole: { entities: db } }, user),
  toldMissed: (user) => forgetMissed(db, user),
  setWeeklyList: (user, kind) => setWeeklyList(user, kind, db),
  readIdea: (text, lang, known) => readIdea(text, lang, known),
  // What people have asked for before, so the same idea is counted as one (ideas.js).
  async ideas() {
    const rows = await db.DeweyEvent.filter({ kind: 'suggestion' }, '-created_date', 300);
    return [...new Set(rows.map((r) => r.wanted).filter(Boolean))].slice(0, 60);
  },
  pickBooks: (text, books, lang, known) => pickBooks(text, books, lang, known),
  beyond: async (user, text, talk, memory) => inCatalogue(await searchBeyond(text, { lang: user.lang, talk, memory }), (queries) => shelfDeps.lookup(queries, user)),

  // For someone who just added books (suggest.js): what friends and groups have free, without what they have
  // asked for or borrowed before, and nobody who leaves requests unanswered. He never says why one is left out.
  async suggestable(user) {
    const [books, asked, had, open, ended] = await Promise.all([
      lendable(user),
      db.LendingRequest.filter({ requester_email: user.email }, '-created_date', 500),
      db.LendingHistory.filter({ borrower_email: user.email }, '-created_date', 500),
      db.LendingRequest.filter({ status: 'pending' }, '-created_date', 1000),
      db.LendingRequest.filter({ status: 'cancelled' }, '-created_date', 1000),
    ]);
    const silent = [...new Set(open.filter((r) => Date.now() - new Date(r.created_date).getTime() > NO_ANSWER_DAYS * 86400000).concat(ended.filter((r) => leftUnanswered(r))).map((r) => r.owner_email).filter(Boolean))];
    const theirs = silent.length ? await db.Book.filter({ owner_email: { $in: silent } }) : [];
    const out = new Set([...asked, ...had].map((r) => r.book_id).concat(theirs.map((b) => b.id)));
    return books.filter((b) => b.status === 'available' && b.source !== 'nearby' && !out.has(b.book_id));
  },
  // Their own books, never those they hide, and how they rated what they borrowed.
  async tasteOf(user) {
    const me = user.email.toLowerCase();
    const [books, loans] = await Promise.all([shelfBooks(db, user), pastLoans(db, user.email)]);
    const plain = ({ title, author }) => ({ title, author: author || '' });
    const rated = (ok) => loans.filter((l) => l.role === 'borrower' && l.book_rating && ok(l.book_rating)).map((l) => plain({ title: l.book_title, author: l.author }));
    return {
      shelf: books.filter((b) => String(b.owner_email).toLowerCase() === me && String(b.only_me) !== 'true').map(plain),
      loved: rated((n) => n >= 4), disliked: rated((n) => n <= 2),
    };
  },
  pickNext: (added, books, lang, taste) => pickNext(added, books, lang, taste),

  // What books are worth (photoAsk.js).
  prices: (user, books) => searchPrices(books.map((b) => ({ title: b.title, author: b.author, isbn13: toIsbn13(b.isbn13 || b.isbn) })), { country: countryFor(user) }),
  newPrice: (isbn) => (process.env.ISBN_DB_API_KEY ? listPrice(process.env.ISBN_DB_API_KEY, isbn) : null),

  // The most popular books, on Shelf and beyond it (popular.js).
  mostBorrowed: () => mostBorrowed(db),
  bestsellers: (lang, now) => searchBestsellers(lang, now),

  loanHistory: (user) => loanHistory(db, user.email),

  // Books from street bookcases (street.js). Nothing on the sticker says who took or left it.
  street: {
    find: async (code) => { const s = await findSticker(db, code); return s && { code: s.code, title: s.title, home: s.kind === 'home' }; },
    took: async (code) => { const s = await findSticker(db, code); return !!s && s.kind !== 'home' && enough(async () => { await taken(db, s); return true; }); },
    left: async (code, id) => {
      const s = await findSticker(db, code);
      const place = s && s.kind !== 'home' && await enough(() => left(db, s, id));
      if (place) await tellWishers({ asServiceRole: { entities: db } }, s, place);
      return !!place;
    },
    all: () => allBookcases({ asServiceRole: { entities: db } }),
    // The codes of the stickers in these photos, and the ISBNs of the barcodes.
    codesIn: async (images) => [...new Set((await Promise.all(images.map(async (i) => findQrCodes({ data: await toJpeg(i) })))).flat().map(readSticker).filter(Boolean))],
    isbnsIn: async (images) => [...new Set((await Promise.all(images.map(async (i) => findIsbnBarcodes({ data: await toJpeg(i) })))).flat().map((c) => c.isbn))],
    // Which book a sticker is in. A home sticker's book is then theirs (functions/shared/homeStickers.ts).
    async put(user, code, book) {
      const s = await findSticker(db, code);
      const key = process.env.ISBN_DB_API_KEY;
      if (s.kind !== 'home') return enough(() => putIn(db, s, book, key));
      let found = book;
      if (book.isbn && !book.title) {
        const raw = await bookByIsbn(key, book.isbn);
        if (!raw) return { status: 'no_book' };
        const b = mapBook(raw);
        found = { title: b.title, author: b.author, isbn: book.isbn, cover_image: b.cover_image };
      }
      try {
        const { data } = await invokeFunction('homeSticker', { action: 'claim', code, ...found }, { actorEmail: user.email });
        return { status: 'mine', title: data.sticker.book?.title || found.title, added: data.added };
      } catch (e) {
        if (e.status === 409) return { status: 'theirs' };
        throw e;
      }
    },
  },

  // Books they asked Dewey to look out for (wishes.js).
  // The same list as "Want to read" on the website, where a star adds to it (functions/wantToRead.ts).
  wishes: (user) => db.BookWish.filter({ user_email: user.email.toLowerCase() }, '-created_date', 500),
  async addWish(user, { title, author = '' }) {
    const mine = await shelfDeps.wishes(user);
    const same = byTitle(title, mine).find((w) => w.title.toLowerCase() === title.toLowerCase());
    if (same?.found_at) await db.BookWish.update(same.id, { found_at: null }); // told once already: look again
    if (same || mine.length >= 500) return;
    await db.BookWish.create({ user_email: user.email.toLowerCase(), title: title.slice(0, 200), author: author.slice(0, 200) });
  },
  dropWish: (id) => db.BookWish.delete(id),

  // The ones they may mean when nothing has that title (match.js): a copy that's free first.
  async matchBooks(user, words, q) {
    const books = await lendable(user);
    return matchBooks(words, q, [...books.filter((b) => b.status === 'available'), ...books.filter((b) => b.status !== 'available')]);
  },

  // Copies on friends' and groups' shelves (what getFriendBooks shows on the
  // website), and how many other people on Shelf have it, without who.
  async findBooks(user, q) {
    const same = (b) => titlesAgree(q.title, b.title) || isOnShelf(q, [{ title: b.title, author: b.author, isbn: '' }]);
    const mine = (await lendable(user)).filter(same);
    const word = (q.title.split(/\s+/).find((w) => w.length > 3) || q.title).replace(/[%_\\]/g, '');
    const { data: rows } = await admin.from('books').select('id,title,author,status,owner_email')
      .ilike('title', `%${word}%`).neq('status', 'personal').limit(300);
    const known = new Set(mine.map((m) => m.book_id));
    const own = await household(db, user.email);
    const owners = new Set((rows || [])
      .filter((b) => !known.has(b.id) && !own.includes(String(b.owner_email || '').toLowerCase()) && same(b))
      .map((b) => String(b.owner_email).toLowerCase()));
    return { mine, elsewhere: owners.size };
  },

  // People whose books they can borrow, nearest first (near.js).
  async nearby(user) {
    const { data } = await invokeFunction('getFriendBooks', {}, { actorEmail: user.email });
    const people = new Map();
    for (const b of data.books) {
      const key = b.library_id || b.ownerName;
      const p = people.get(key) || { who: b.ownerName || 'A friend', area: b.area || '', group_name: b.source === 'group' ? b.group_name || '' : '', near: !!b.near, rank: b.near_rank, count: 0 };
      p.count += 1;
      people.set(key, p);
    }
    return { area: data.area, alone: !data.friendCount && !data.groupCount && !people.size, people: [...people.values()].sort((a, b) => a.rank - b.rank) };
  },
  setArea: async (user, where) => saveArea(db, user, await homeShelf(db, user), where, user.lang),
  myArea: async (user) => ownPlace(await db.Library.filter({ owner_email: user.email }))?.address || '',

  async requestBorrow(user, o) {
    const { data } = await invokeFunction('requestBook', {
      book_id: o.book_id,
      borrower_name: user.full_name || user.username || 'A Shelf member',
      borrower_email: user.email,
      ...(o.source === 'group' && o.group_id ? { group_id: o.group_id } : {}),
    }, { actorEmail: user.email });
    if (data?.error) throw new Error(data.error);
    return data;
  },

  saidNoBooks: (user) => saidNoBooks(db, user),

  async depositState(user) {
    if (!depositsEnabled()) return null;
    const me = user.email.toLowerCase();
    const [asked, cards, out, back] = await Promise.all([
      openRequestsFor(db, user).then((all) => all.filter((r) => r.status === 'pending')),
      db.Deposit.filter({ borrower_email: me, status: 'requested' }, '-created_date', 10),
      db.Deposit.filter({ lender_email: me, status: 'active' }, '-created_date', 10),
      db.Deposit.filter({ lender_email: me, status: 'released' }, '-updated_date', 20),
    ]);
    const known = await Promise.all(asked.map((r) => howKnown(db, me, r.requester_email)));
    return {
      currency: currencyFor(user),
      requests: asked.filter((_, i) => known[i] !== 'friend').map((r) => ({ id: r.id, name: r.requester_name || 'the borrower', title: r.book_title })),
      cards: cards.map((d) => ({ id: d.id, title: d.book_title, amount: money(d.amount, d.currency) })),
      damaged: back.filter((d) => canReportDamage(d)).map((d) => ({ id: d.id, title: d.book_title, name: d.borrower_name || 'the borrower' })),
      out: out.map((d) => ({ id: d.id, title: d.book_title, name: d.borrower_name || 'the borrower' })),
    };
  },

  async myCard(user) {
    return cardView(await savedCard(db, user.email));
  },

  async askDeposit(user, requestId, amount) {
    return (await invokeFunction('respondLendingRequest', { request_id: requestId, action: 'approve', deposit_amount: amount }, { actorEmail: user.email })).data;
  },

  async watchBook(user, o) {
    const { data } = await invokeFunction('joinWaitlist', { book_id: o.book_id, name: user.full_name || '', email: user.email }, { actorEmail: user.email });
    if (data?.error) throw new Error(data.error);
    return data;
  },
  transcribe: (audio) => transcribeAudio(audio),

  // notifyFriends: false adds the books without queuing "new on your friends' shelves"
  // notes for the weekly digest (the /agent-sim test page uses it).
  async addBooks(user, books, { notifyFriends = true } = {}) {
    const lib = await homeShelf(db, user);
    const added = [];
    const failed = [];
    // A few at a time: a whole shelf one by one takes too long.
    for (let i = 0; i < books.length; i += 5) {
      const some = books.slice(i, i + 5);
      const saved = await Promise.all(some.map((b) => invokeFunction('createBook', { bookData: toBookData(lib.id, b), allowDuplicate: true, notifyFriends }, { actorEmail: user.email })
        .then(({ data }) => data?.book).catch((e) => { console.error('agent addBooks', b.title, e.message); return null; })));
      // createBook leaves out the "cover not available" picture; another edition may have a real one.
      const covers = await Promise.all(some.map(async (b, j) => {
        if (!saved[j]?.id || saved[j].cover_image || !b.cover_image) return saved[j]?.cover_image;
        const url = await shelfDeps.coverFor(user, b, null);
        if (url) await db.Book.update(saved[j].id, { cover_image: url }).catch((e) => console.error('agent addBooks cover', e.message));
        return url;
      }));
      some.forEach((b, j) => (saved[j]?.id ? added.push({ ...b, id: saved[j].id, cover_image: covers[j] || undefined }) : failed.push(b)));
    }
    return { added, failed };
  },

  async existingBooks(user) {
    const books = await shelfBooks(db, user); // with those of whoever they share a shelf with
    return books.map((b) => ({ id: b.id, title: b.title, author: b.author, isbn: b.isbn, cover_image: b.cover_image || '', needs_isbn: !!b.needs_isbn }));
  },

  async loadState(user) {
    const fresh = await db.User.get(user.id);
    return fresh?.agent_state || {};
  },

  async saveState(user, state) {
    await db.User.update(user.id, { agent_state: state });
  },

  // Every chat they've had with him, newest first (memory.js), and forgetting them.
  history: (user) => db.DeweyEvent.filter({ user_email: user.email.toLowerCase(), kind: { $in: REMEMBERED } }, '-created_date', 5000),
  forgetChats: (user) => db.DeweyEvent.deleteMany({ user_email: user.email.toLowerCase() }),

  // The message ({ said, kind }) that he answered with `reply`, a message of his they swiped on.
  async askedBefore(user, reply) {
    const rows = await db.DeweyEvent.filter({ user_email: user.email.toLowerCase() }, '-created_date', 200);
    const start = scrub(reply).slice(0, 80);
    return (start && rows.find((r) => r.said && r.reply?.includes(start))) || null;
  },

  // Never lets a note about the conversation get in the way of it.
  record: (user, event) => db.DeweyEvent.create(learnRow(user, event)).catch((e) => console.error('agent record', e.message)),

  signInLink: async (user, next) => (await import('./identity.js')).signInLink(user, next),
  usePhotoScans: (user, count) => usePhotoScans(db, user.email, count),

  shelfUrl: (user) => (user.username ? `${APP_URL}/shelf/${user.username}` : `${APP_URL}/dashboard`),
};
