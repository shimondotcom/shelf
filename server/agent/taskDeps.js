// Real implementations of what about.js and tasks.js need. Each change goes through the
// function the website uses, as this person, so the same checks and messages apply.
import { admin, invokeFunction } from '../client.js';
import { normEmail, publicEmail, publicName } from '../shared/groups.js';
import { connectionsOf } from '../shared/invites.js';
import { CURRENCIES, currencyFor, depositsEnabled, howKnown, money } from '../shared/deposits.js';
import { waiting } from '../shared/inviteOnly.js';
import { zoneOf } from '../shared/nudges.js';
import { openRequestsFor, partnerOf, readerOf, runsBook, shelfBooks } from '../shared/household.js';
import { expiredPickup } from '../shared/pickupLimit.js';
import { roleIn, stillWaiting, waitingFor } from '../shared/handover.js';
import { BUCKET, deletePhotos, draftFolder, newPhotoPath, ownDraft, photoLink, savePhoto } from '../shared/handoverPhoto.js';
import { askNow } from '../shared/ratingAsks.js';
import { smallJpeg } from './vision.js';

const photos = () => admin.storage.from(BUCKET);

const both = (email) => ({ $in: [...new Set([email, normEmail(email)])] });

// Requests for more time stay "pending" when the book simply comes back, so only those for a
// loan that is still going count, the latest for each book.
export async function liveExtensions(db, rows) {
  if (!rows.length) return [];
  const books = new Map((await db.Book.filter({ id: { $in: [...new Set(rows.map((r) => r.book_id))] } })).map((b) => [b.id, b]));
  const seen = new Set();
  return rows.filter((r) => {
    const b = books.get(r.book_id);
    if (b?.status !== 'checked_out' || normEmail(b.borrower_email) !== normEmail(r.borrower_email) || seen.has(r.book_id)) return false;
    seen.add(r.book_id);
    return true;
  });
}

export function taskDeps(db) {
  // Theirs, and whoever they share a shelf with (shared/household.ts).
  const bothOf = async (user) => {
    const partner = await partnerOf(db, user.email);
    return { $in: [...both(user.email).$in, ...(partner ? [partner] : [])] };
  };
  const own = async (user, id) => {
    const book = (await db.Book.filter({ id }))[0];
    const status = !book ? 404 : !(await runsBook(db, user, book)) ? 403 : 0;
    if (status) throw Object.assign(new Error('not their book'), { status });
    if (book.status === 'checked_out') throw Object.assign(new Error('lent out'), { status: 409 });
    return book;
  };

  // Friends and members of their groups, with addresses. A friend added by address may have no
  // name on the connection, but one on their account by now, or none at all. Friends see each
  // other's address; a group member without a name is left out, so theirs is never shown.
  const people = async (user) => {
    const me = normEmail(user.email);
    const [friends, groups] = await Promise.all([connectionsOf(db, me), db.GroupMembership.filter({ user_email: me, status: 'active' })]);
    const members = groups.length ? await db.GroupMembership.filter({ group_id: { $in: groups.map((g) => g.group_id) }, status: 'active' }) : [];
    const mine = friends.filter((c) => c.status === 'accepted');
    const emails = [...new Set(mine.flatMap((c) => [c.email, normEmail(c.email)]))].filter(Boolean);
    const accounts = new Map((emails.length ? await db.User.filter({ email: { $in: emails } }) : []).map((u) => [normEmail(u.email), publicName(u.full_name, '')]));
    const found = new Map();
    for (const c of mine) {
      const email = normEmail(c.email);
      const name = publicName(c.name, '') || accounts.get(email) || '';
      if (email && email !== me && !found.has(email)) found.set(email, { id: c.id, name, email, friend: true, joined: accounts.has(email) || !publicEmail(email) });
    }
    for (const m of members) {
      const email = normEmail(m.user_email);
      const name = publicName(m.user_name, '');
      if (!email || email === me || !name) continue;
      if (!found.has(email)) found.set(email, { id: m.id, name, email });
      else if (!found.get(email).name) found.get(email).name = name;
    }
    return [...found.values()].filter((p) => p.name || publicEmail(p.email));
  };

  return {
    // Their stars for the other person in a loan (rate.js).
    rate: (user, loanId, about, rating) => invokeFunction('submitReview', { lending_history_id: loanId, about, rating, in_chat: true }, { actorEmail: user.email }),

    async myBooks(user) {
      const me = normEmail(user.email);
      const books = await shelfBooks(db, user);
      // theirs: it belongs to whoever they share the shelf with, so only that person can hide it.
      // taken: the other one is reading it.
      return books.map((b) => ({ ...(normEmail(b.owner_email) !== me && { theirs: true }), ...(b.status === 'personal' && readerOf(b) !== me && { taken: true }), id: b.id, title: b.title, author: b.author || '', status: b.status, who: publicName(b.borrower_name, 'A member'), due: b.due_date || '', hidden: !!b.only_me }));
    },

    async borrowedBooks(user) {
      const { data } = await invokeFunction('getBorrowedBooks', {}, { actorEmail: user.email });
      return (data?.books || []).map((b) => ({ id: b.id, library_id: b.library_id, title: b.title, author: b.author || '', status: b.status, who: publicName(b.owner_name, 'A member'), due: b.due_date || '' }));
    },

    // Their groups and friends, as the website shows them.
    async myGroups(user) {
      const { data } = await invokeFunction('getMyGroups', {}, { actorEmail: user.email });
      return {
        groups: data.groups.map((g) => ({ id: g.id, name: g.name, admin: g.role === 'admin', members: g.memberCount, books: g.bookCount, city: g.city, goal: g.goal })),
        invited: data.invitations.map((i) => i.group_name).filter(Boolean),
      };
    },
    async groupMembers(user, id) {
      const { data } = await invokeFunction('getGroupDetail', { group_id: id }, { actorEmail: user.email });
      return data.members.map((m) => ({ name: m.user_name, admin: m.role === 'admin', me: m.isMe }));
    },
    async myFriends(user) {
      const { data } = await invokeFunction('getMyConnections', {}, { actorEmail: user.email });
      const me = normEmail(user.email);
      const asked = (c) => normEmail(c.requester_email) === me;
      const name = (c) => publicName(asked(c) ? c.recipient_name : c.requester_name, '');
      const email = (c) => normEmail(asked(c) ? c.recipient_email : c.requester_email);
      const friends = data.connections.filter((c) => c.status === 'accepted' && !c.not_joined);
      // Someone added by their address has no name on the connection, but may have one by now.
      const nameless = friends.filter((c) => !name(c)).map(email);
      const users = nameless.length ? await db.User.filter({ email: { $in: nameless } }) : [];
      const now = new Map(users.map((u) => [normEmail(u.email), publicName(u.full_name, '')]));
      return {
        friends: friends.map((c) => name(c) || now.get(email(c)) || ''),
        asking: data.connections.filter((c) => c.status === 'pending' && !asked(c)).map(name).filter(Boolean),
      };
    },

    // The same numbers as the homepage.
    async shelfTotals() {
      const { data } = await invokeFunction('getPlatformStats', {});
      return { books: data.totalBooks, people: data.sharingMembers };
    },

    // Everyone who joined Shelf in the last 90 days, newest first, for an admin's question.
    async newPeople(user) {
      if (user.role !== 'admin') return { zone: 'UTC', people: [] };
      const [[link], rows] = await Promise.all([
        db.WhatsappLink.filter({ user_id: user.id }, null, 1),
        db.User.filter({ created_date: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString() } }, '-created_date', 2000),
      ]);
      return {
        zone: zoneOf(link ? { ...user, phone_number: link.phone } : user),
        people: rows.filter((u) => !u.disabled && u.id !== user.id).map((u) => ({ name: u.full_name, waitlist: waiting(u), at: u.created_date })),
      };
    },

    async openRequests(user) {
      const rows = await openRequestsFor(db, user);
      return rows.map((r) => ({ id: r.id, book_id: r.book_id, title: r.book_title || '', name: publicName(r.requester_name, 'A member'), status: r.status, due: r.due_date || '' }));
    },

    // What they asked to borrow and don't have yet, waiting for an answer or approved.
    async sentRequests(user) {
      const rows = await db.LendingRequest.filter({ requester_email: both(user.email), status: { $in: ['pending', 'approved'] } }, '-created_date', 50);
      const loans = rows.length ? await db.LendingHistory.filter({ book_id: { $in: [...new Set(rows.map((r) => r.book_id))] } }, '-created_date', 500) : [];
      return rows.filter((r) => stillWaiting(r, loans))
        .map((r) => ({ id: r.id, book_id: r.book_id, title: r.book_title || '', name: publicName(r.owner_name, 'A member'), status: r.status, due: r.due_date || '' }));
    },

    // Who asked for these books of theirs and hasn't had them yet (tasks.js, before a book goes).
    waitingFor: (user, ids) => waitingFor(db, user.email, ids),

    async openExtensions(user) {
      const rows = await liveExtensions(db, await db.ExtensionRequest.filter({ owner_email: await bothOf(user), status: 'pending' }, '-created_date', 50));
      return rows.map((r) => ({ id: r.id, book_id: r.book_id, title: r.book_title || '', name: publicName(r.borrower_name, 'A member'), due: r.requested_due_date || '' }));
    },

    // Approved requests whose book hasn't changed hands yet, as lender or borrower (handover.js).
    async openHandovers(user) {
      const [me, ...mine] = await Promise.all([
        db.User.get(user.id),
        ...['owner_email', 'requester_email'].map((f) => db.LendingRequest.filter({ [f]: both(user.email), status: 'approved' }, '-created_date', 50)),
      ]);
      const requests = mine.flat();
      const loans = requests.length ? await db.LendingHistory.filter({ book_id: { $in: [...new Set(requests.map((r) => r.book_id))] } }, '-created_date', 500) : [];
      return Promise.all(requests.filter((r) => stillWaiting(r, loans)).map(async (r) => {
        const role = roleIn(r, user.email);
        const known = role === 'lender' ? await howKnown(db, r.owner_email, r.requester_email) : 'friend';
        return {
          id: r.id, role, at: r.updated_date, title: r.book_title || '', who: publicName(role === 'lender' ? r.requester_name : r.owner_name, 'A member'),
          phone: role === 'lender' ? r.requester_phone || '' : '', plan: r.handover || null, checks: r.handover_checks || null,
          place: (role === 'lender' && me?.pickup_place?.text) || '',
          friend: role === 'lender' && known === 'friend', stranger: ['stranger', 'unknown'].includes(known), unknown: known === 'unknown',
        };
      }));
    },
    // A request that ended because nobody picked the book up (shared/pickupLimit.ts).
    async expired(user, id) {
      const [r] = await db.LendingRequest.filter({ id });
      const role = r && roleIn(r, user.email);
      return role && expiredPickup(r) ? { id: r.id, book_id: r.book_id, role, title: r.book_title || '', who: publicName(role === 'lender' ? r.requester_name : r.owner_name, 'A member') } : null;
    },
    // Sharing one shelf with someone (shareShelf.js).
    shelfSharing: async (user) => (await invokeFunction('shelfPartner', {}, { actorEmail: user.email })).data,
    changeSharing: async (user, action, id) => (await invokeFunction('shelfPartner', { action, id }, { actorEmail: user.email })).data,

    // Someone waiting for a yes, and how well this lender knows them (know.js). Null when it isn't
    // their request, or it was answered.
    async asker(user, request_id) {
      const [r] = await db.LendingRequest.filter({ id: request_id, owner_email: await bothOf(user), status: 'pending' });
      if (!r) return null;
      const known = depositsEnabled() ? await howKnown(db, user.email, r.requester_email) : 'friend';
      return { id: r.id, title: r.book_title || '', who: publicName(r.requester_name, 'A member'), known: known === 'stranger' && r.nearby ? 'nearby' : known };
    },
    async askUsualDeposit(user, request_id) {
      const currency = currencyFor(user);
      const { suggested } = CURRENCIES[currency];
      const { data } = await invokeFunction('respondLendingRequest', { request_id, action: 'approve', deposit_amount: suggested / 100 }, { actorEmail: user.email });
      return { amount: money(suggested, currency), ready: !!data?.card_ready, lent: data?.status === 'lent' };
    },
    sayKnown: async (user, request_id, knows) => (await invokeFunction('respondLendingRequest', { request_id, action: 'know', knows }, { actorEmail: user.email })).data,
    arrange: async (user, request_id, action, text = '', remember = false, photo = null) => (await invokeFunction('arrangeHandover', { request_id, action, text, remember, photo }, { actorEmail: user.email })).data,
    remindPickup: async (user, request_id) => (await invokeFunction('arrangeHandover', { request_id, action: 'remind' }, { actorEmail: user.email })).data,
    // A photo of where a book is, kept until they say whether to send it (shared/handoverPhoto.ts).
    keepPhoto: async (user, image) => savePhoto(photos(), newPhotoPath(draftFolder(user)), await smallJpeg(image)),
    async openPhoto(user, path) {
      const { data, error } = ownDraft(path, user) ? await photos().download(path) : { error: new Error('not their photo') };
      if (error) throw error;
      return { data: new Uint8Array(await data.arrayBuffer()), mediaType: 'image/jpeg' };
    },
    dropPhoto: async (user, path) => { if (ownDraft(path, user)) await deletePhotos(photos(), [path]); },
    photoLink: (path) => photoLink(photos(), path),
    forgetPlace: async (user) => (await invokeFunction('arrangeHandover', { action: 'forget' }, { actorEmail: user.email })).data,
    pickedUp: async (user, request_id) => (await invokeFunction('respondLendingRequest', { request_id, action: 'handover' }, { actorEmail: user.email })).data,

    // Without email addresses: these end up in the saved conversation, and members never
    // get to see each other's (publicEmail).
    contacts: async (user) => (await people(user)).map(({ id, name, email, friend, joined }) => (friend ? { id, name, friend, joined, address: publicEmail(email) } : { id, name })),

    async doTask(user, kind, { book, to, date }) {
      const call = async (name, body) => (await invokeFunction(name, body, { actorEmail: user.email })).data || {};
      switch (kind) {
        case 'lend': {
          if (!book.request_id) {
            if (to.phone) return call('lendBook', { book_id: book.id, borrower_name: to.name || '', borrower_phone: to.phone, due_date: date });
            const email = to.email || (await people(user)).find((p) => p.id === to.id)?.email;
            if (!email) throw Object.assign(new Error('no longer connected'), { status: 409 });
            return call('lendBook', { book_id: book.id, borrower_name: to.name || '', borrower_email: email, due_date: date });
          }
          const [request] = await db.LendingRequest.filter({ id: book.request_id, owner_email: await bothOf(user) });
          if (!request || !['pending', 'approved'].includes(request.status)) throw Object.assign(new Error('request closed'), { status: 409 });
          // Handing the book over is a yes, if they hadn't said it yet. On a shared shelf the
          // loan is then theirs, whoever owns the book.
          const takesOver = request.status === 'pending' && normEmail(request.owner_email) !== normEmail(user.email);
          await db.LendingRequest.update(request.id, { status: 'approved', due_date: date, ...(takesOver && { owner_email: user.email, owner_name: user.full_name || request.owner_name }) });
          return call('respondLendingRequest', { request_id: request.id, action: 'handover' });
        }
        case 'approve':
        case 'decline': {
          if (book.extension_id) {
            const answer = await call('handleExtensionRequest', { action: kind === 'approve' ? 'approve' : 'reject', extensionRequestId: book.extension_id });
            if (answer.alreadyHandled) throw Object.assign(new Error('already answered'), { status: 409 });
            return {};
          }
          const { status } = await call('respondLendingRequest', { request_id: book.request_id, action: kind === 'approve' ? 'approve' : 'reject' });
          return { lent: status === 'lent' }; // they had the book already (in_hand)
        }
        case 'cancel_request':
          return call('cancelBorrowRequest', { request_id: book.request_id });
        case 'got_back':
        case 'gave_back': {
          const back = await call('returnBook', { book_id: book.id });
          const awaiting = !!back.awaiting_owner;
          // He asks for the rating in the same message, so the job doesn't write to them about it.
          return { awaiting, damage: !!back.damage_deposit_id, rate: awaiting ? null : await askNow(db, user, book.id).catch((e) => { console.error('agent rating', e.message); return null; }) };
        }
        case 'give_time':
          return call('extendLoan', { book_id: book.id, new_due_date: date });
        case 'ask_time':
          return call('handleExtensionRequest', { action: 'request', book_id: book.id, requested_due_date: date });
        case 'remind': {
          const r = await call('sendLoanReminder', { book_id: book.id });
          return { sent: r.skipped ? false : r.sent };
        }
        case 'remove': {
          await own(user, book.id);
          // Someone asked since the question: the yes didn't cover telling them no.
          const { deleted } = await call('deleteBook', { book_id: book.id, requests: book.requests });
          if (!deleted) throw Object.assign(new Error('someone asked for it'), { status: 409 });
          return {};
        }
        case 'hide':
        case 'show': {
          // Hiding a book is for its owner: hidden from whoever they share with, too.
          const { owner_email, only_me } = await own(user, book.id);
          if (normEmail(owner_email) !== normEmail(user.email) && (kind === 'hide' || only_me)) throw Object.assign(new Error('not their book'), { status: 403 });
          return db.Book.update(book.id, {
            status: kind === 'hide' ? 'personal' : 'available',
            // The website's "currently reading" is also status personal; only_me tells them apart.
            only_me: kind === 'hide',
            status_updated_at: new Date().toISOString(),
          });
        }
      }
      throw new Error(`unknown task ${kind}`);
    },
  };
}
