// Real implementations of what account.js needs. Each one reads only what belongs to this
// person, through the function their own page uses where there is one.
import { invokeFunction } from '../client.js';
import { normEmail, publicName } from '../shared/groups.js';
import { invitesLeft } from '../shared/inviteOnly.js';
import { openRequestsFor, partnerOf } from '../shared/household.js';
import { alertChannel, hasInbox } from '../shared/whatsappAlerts.js';
import { depositsEnabled, howKnown } from '../shared/deposits.js';
import { cardView, savedCard } from '../shared/savedCards.js';
import { ownPlace } from '../shared/area.js';
import { newBooksOn } from '../shared/newBooks.js';
import { liveExtensions } from './taskDeps.js';
import { handleFriendButton, handleGroupButton } from './alerts.js';
import { handleShelfButton } from './shareShelf.js';
import { say } from './lang.js';

const both = (email) => ({ $in: [...new Set([email, normEmail(email)])] });
const DAY = 86400000;
const LANGUAGE = { en: 'English', he: 'עברית', ar: 'العربية', es: 'Español', fr: 'Français', de: 'Deutsch', hi: 'हिन्दी', pt: 'Português', zh: '中文' };

export function accountDeps(db, invoke = invokeFunction) {
  const mine = async (user, name, body = {}) => (await invoke(name, body, { actorEmail: user.email })).data;

  return {
    async waiting(user) {
      const me = normEmail(user.email);
      const partner = await partnerOf(db, user.email);
      const [borrow, more, friends, invited, admin, shelves] = await Promise.all([
        openRequestsFor(db, user).then((rows) => rows.filter((r) => r.status === 'pending')),
        db.ExtensionRequest.filter({ owner_email: { $in: [...both(user.email).$in, ...(partner ? [partner] : [])] }, status: 'pending' }, '-created_date', 50).then((rows) => liveExtensions(db, rows)),
        db.Connection.filter({ recipient_email: both(user.email), status: 'pending' }, '-created_date', 50),
        db.GroupInvitation.filter({ invited_email: me, status: 'pending' }, '-created_date', 50),
        db.GroupMembership.filter({ user_email: me, status: 'active', role: 'admin' }),
        partner ? [] : mine(user, 'shelfPartner').then((s) => s.received).catch((e) => { console.error('agent shelf invites', e.message); return []; }),
      ]);
      const join = admin.length ? await db.GroupJoinRequest.filter({ group_id: { $in: admin.map((m) => m.group_id) }, status: 'pending' }, '-created_date', 50) : [];
      const known = depositsEnabled() ? await Promise.all(borrow.map((r) => howKnown(db, user.email, r.requester_email))) : [];
      return [
        ...borrow.map((r, i) => ({ type: 'borrow', id: r.book_id, request_id: r.id, title: r.book_title || '', who: publicName(r.requester_name, 'A member'), due: r.due_date || '', stranger: ['stranger', 'unknown'].includes(known[i]) })),
        ...more.map((r) => ({ type: 'more', id: r.book_id, extension_id: r.id, title: r.book_title || '', who: publicName(r.borrower_name, 'A member'), due: r.requested_due_date || '' })),
        ...friends.map((c) => ({ type: 'friend', id: c.id, title: '', who: publicName(c.requester_name, 'A member') })),
        ...shelves.map((s) => ({ type: 'shelf', id: s.id, title: '', who: s.name })),
        ...invited.map((i) => ({ type: 'invited', id: i.id, title: '', group: i.group_name || '' })),
        ...join.map((r) => ({ type: 'join', id: r.id, title: '', who: publicName(r.requester_name, 'A member'), group: r.group_name || '' })),
      ];
    },

    // The functions behind these check that it's theirs to answer.
    async answerWaiting(user, item, yes) {
      const who = { user, contact: { lang: user.lang } };
      if (item.type === 'friend') return (await handleFriendButton(who, { action: yes ? 'accept' : 'decline', connectionId: item.id }, { entities: db, invoke }))[0];
      if (item.type === 'invited') return (await handleGroupButton(who, { action: yes ? 'accept' : 'decline', invitationId: item.id }, { entities: db, invoke }))[0];
      if (item.type === 'shelf') return (await handleShelfButton(who, { action: yes ? 'accept' : 'decline', id: item.id }, { invoke }))[0];
      const vars = { name: say(user.lang, item.who), group: item.group };
      await mine(user, 'respondGroupJoinRequest', { request_id: item.id, action: yes ? 'approve' : 'decline' });
      return yes ? say(user.lang, '✓ {name} is in {group} now.', vars) : say(user.lang, "OK, {name} won't join {group}.", vars);
    },

    // What's still open, and the noes of the last month. Requests that became a loan are left out.
    async askedFor(user) {
      const [requests, more, open] = await Promise.all([
        db.LendingRequest.filter({ requester_email: both(user.email), status: { $in: ['pending', 'approved', 'rejected'] } }, '-created_date', 50),
        db.ExtensionRequest.filter({ borrower_email: both(user.email), status: 'pending' }, '-created_date', 50).then((rows) => liveExtensions(db, rows)),
        this.openHandovers(user),
      ]);
      const lenders = more.length ? new Map(((await mine(user, 'getBorrowedBooks')).books || []).map((b) => [b.id, b.owner_name])) : new Map();
      const waiting = new Set(open.map((h) => h.id));
      const recent = (r) => Date.now() - new Date(r.updated_date).getTime() < 30 * DAY;
      return [
        ...requests.filter((r) => (r.status === 'approved' ? waiting.has(r.id) : r.status === 'pending' || recent(r)))
          .map((r) => ({ title: r.book_title || '', who: publicName(r.owner_name, 'A member'), status: r.status })),
        ...more.map((r) => ({ title: r.book_title || '', who: publicName(lenders.get(r.book_id), 'A member'), status: 'pending', more: true })),
      ];
    },

    async waitlists(user) {
      const partner = await partnerOf(db, user.email);
      const libraries = await db.Library.filter({ owner_email: { $in: [...both(user.email).$in, ...(partner ? [partner] : [])] } });
      const [mineToo, on] = await Promise.all([
        libraries.length ? db.Waitlist.filter({ library_id: { $in: libraries.map((l) => l.id) }, notified: false }, 'created_date', 500) : [],
        db.Waitlist.filter({ email: both(user.email), notified: false }, 'created_date', 200),
      ]);
      const books = new Map();
      for (const w of mineToo) {
        const b = books.get(w.book_id) || { title: w.book_title || '', names: [] };
        b.names.push(publicName(w.name, 'A member'));
        books.set(w.book_id, b);
      }
      return { mine: [...books.values()], on: on.map((w) => w.book_title || '').filter(Boolean) };
    },

    invitesLeft: (user) => invitesLeft(db, user),

    async settings(user) {
      const [u, libraries, sharing] = await Promise.all([db.User.get(user.id), db.Library.filter({ owner_email: both(user.email) }), mine(user, 'shelfPartner').catch(() => null)]);
      return {
        name: publicName(u.full_name, ''), username: u.username || '', email: hasInbox(u.email) ? u.email : '',
        channel: alertChannel(u), language: LANGUAGE[u.locale] || '', area: ownPlace(libraries)?.address || '',
        sharing: u.share_books_with_groups !== false, nearby: !!u.share_nearby, reminders: !!u.reading_nudge && !u.reading_nudge.off,
        summary: !!u.reading_week?.zone, newBooks: newBooksOn() && !u.new_books_off, pickup: !!u.pickup_place?.text, partner: sharing?.partner?.name || '',
      };
    },

    ratings: (user) => mine(user, 'getMyRatings'),
    async plan(user) {
      const p = await mine(user, 'getMyPlan');
      return { billing: p.billing, plan: p.plan, groups: p.usage?.groups ?? 0, limit: p.free_limits.groups };
    },
    myCard: async (user) => cardView(await savedCard(db, user.email)),
    async deposits(user) {
      const { deposits } = await mine(user, 'getMyDeposits');
      return deposits.filter((d) => d.role !== 'admin' && !['released', 'cancelled'].includes(d.status)).map((d) => ({
        title: d.book_title || '', amount: d.amount_text, role: d.role, status: d.status, damage: d.damage, who: publicName(d.role === 'lender' ? d.borrower_name : d.lender_name, 'A member'),
      }));
    },
  };
}
