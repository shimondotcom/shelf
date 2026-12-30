// Real implementations of what invite.js needs, on the logic the website shares.
import { groupNamed } from './about.js';
import { rejoin } from './leaveGroup.js';
import { invokeFunction } from '../client.js';
import { normEmail } from '../shared/groups.js';
import * as invites from '../shared/invites.js';
import { ownPlace } from '../shared/area.js';
import { askToJoin, cityOf, groupsToFind, setFindable } from '../shared/findGroups.js';
import { goalOf } from '../shared/groupGoal.js';
import { stillWaiting } from '../shared/inviteOnly.js';
import { bookPageLink } from '../shared/bookPage.js';

const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// The one item they named: an exact name, or else the only one containing it.
function pick(items, name) {
  const exact = items.filter((i) => same(i.name, name));
  if (exact.length) return exact;
  const q = String(name || '').trim().toLowerCase();
  return q ? items.filter((i) => String(i.name || '').toLowerCase().includes(q)) : [];
}

export function inviteDeps(db) {
  const memberships = async (user) =>
    (await db.GroupMembership.filter({ user_email: normEmail(user.email), status: 'active' })).map((m) => ({ ...m, name: m.group_name }));
  const friends = async (user) =>
    (await invites.connectionsOf(db, user.email)).filter((c) => c.status === 'accepted');

  const myPlace = async (user) => ownPlace(await db.Library.filter({ owner_email: { $in: [...new Set([user.email, normEmail(user.email)])] } }));

  return {
    stillWaiting: (user) => stillWaiting(db, user),
    joinByCode: (user, code, options) => invites.joinByCode(db, user, code, options),
    friendInvite: (user, options) => invites.friendInvite(db, user, options),
    availableBooks: (user, scope) => invites.availableBooks(db, user, scope),
    bookPageLink: (user, scope) => bookPageLink(db, user, scope),

    async groupInvite(user, name) {
      const all = await memberships(user);
      const named = name ? pick(all, name) : all;
      const hits = (await Promise.all((named.length ? named : groupNamed(name, all))
        .map(async (m) => ({ m, group: await db.LendingGroup.get(m.group_id).catch(() => null) })))).filter((h) => h.group);
      if (!hits.length) return { none: true };
      const theirs = hits.filter(({ m, group }) => invites.canShareGroup(group, m));
      const open = theirs.filter(({ group }) => group.join_link_active);
      if (open.length === 1) {
        const [{ group }] = open;
        const [invite, goal] = await Promise.all([invites.groupInvite(db, group, user.lang || user.locale), goalOf(db, group.id)]);
        return { name: group.name, goal, ...invite };
      }
      if (open.length) return { choose: open.map(({ group }) => group.name) };
      // Only an admin can turn the link back on.
      const off = theirs.find(({ m }) => m.role === 'admin');
      return off ? { off: true, name: off.group.name } : { notAdmin: true, name: hits[0].group.name };
    },

    myPlace,

    groupsToFind: (user) => groupsToFind(db, user),
    async askToJoin(user, id, words) {
      const group = await db.LendingGroup.get(id).catch(() => null);
      return group ? askToJoin({ asServiceRole: { entities: db } }, user, group, words, { found: true }) : { status: 'closed' };
    },

    // The group they name, or the newest one they run. near: the city they live in.
    async myGroup(user, name) {
      const all = await memberships(user);
      const hits = name ? pick(all, name) : all.filter((m) => m.role === 'admin').sort((a, b) => String(b.joined_at).localeCompare(String(a.joined_at)));
      if (!hits.length || (name && hits.length > 1)) return null;
      const [m] = hits;
      const [group, place] = await Promise.all([db.LendingGroup.get(m.group_id), myPlace(user)]);
      return { id: group.id, name: group.name, admin: m.role === 'admin', city: group.city?.name || '', near: cityOf(place?.address) };
    },

    // The conversation has checked that they're an admin; here it's checked again.
    async setFindable(user, id, on) {
      if (!(await memberships(user)).some((m) => m.group_id === id && m.role === 'admin')) return { error: 'not_admin' };
      const place = on ? cityOf((await myPlace(user))?.address) : null;
      if (on && !place) return { error: 'not_found' };
      return setFindable(db, await db.LendingGroup.get(id), place, user.lang);
    },

    async startGroup(user, name) {
      try {
        const { data } = await invokeFunction('createLendingGroup', { name }, { actorEmail: user.email });
        return { id: data.group.id, name: data.group.name, ...(await invites.groupInvite(db, data.group, user.lang || user.locale)) };
      } catch (e) {
        if (e.data?.upgrade) return { limit: true };
        throw e;
      }
    },

    async undoJoin(user, undo) {
      if (undo.kind === 'friend') {
        const mine = (await friends(user)).find((c) => c.id === undo.id);
        if (mine) await db.Connection.delete(mine.id);
        return true;
      }
      const m = (await memberships(user)).find((x) => x.id === undo.id);
      return m ? invites.leaveGroup(db, m) : true;
    },

    async removeFriend(user, name) {
      const hits = pick(await friends(user), name);
      if (hits.length === 1) await db.Connection.delete(hits[0].id);
      return hits.map((c) => c.name);
    },

    async leaveGroup(user, name) {
      const hits = pick(await memberships(user), name);
      const left = hits.length === 1 ? await invites.leaveGroup(db, hits[0]) : false;
      return { names: hits.map((m) => m.name), left };
    },

    rejoin: (user) => rejoin(db, user),

    async people(user) {
      const [f, g] = await Promise.all([friends(user), memberships(user)]);
      return { friends: f.map((c) => (c.name && !c.name.includes('@') ? c.name : 'A member')), groups: g.map((m) => m.name) };
    },
  };
}
