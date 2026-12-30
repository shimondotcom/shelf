import { createClientFromRequest } from '../server/client.js';
import { normEmail, groupSharedBooks, publicName } from "./shared/groups.ts";
import { publicBook, publicLibrary } from "./shared/publicShelf.ts";
import { placesFor } from "./shared/area.ts";
import { booksAround } from "./shared/nearby.ts";
import { allPartners, shelfName, withPartners } from "./shared/household.ts";

// Everything the signed-in member can borrow: books on friends' shelves, books their lending
// groups share, and those of readers nearby who chose to share (shared/nearby.ts). Each book says where it comes from, so a
// group book never looks like it needs a friendship first.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = normEmail(user.email);

    // Everything here that doesn't depend on something else is fetched at the same time:
    // people wait for this list when they open Shelf.
    const [allConnections, allLibs, memberships, partners] = await Promise.all([
      api.asServiceRole.entities.Connection.list('-created_date', 500),
      api.asServiceRole.entities.Library.list('-created_date', 500),
      api.asServiceRole.entities.GroupMembership.filter({ user_email: userEmail, status: 'active' }),
      allPartners(api.asServiceRole.entities),
    ]);

    // Accepted connections, both directions.
    const myConnections = allConnections.filter(c =>
      c.status === 'accepted' && (
        normEmail(c.requester_email) === userEmail ||
        normEmail(c.recipient_email) === userEmail
      )
    );

    // A friend's shelf can be shared, and so can this member's: those books are their own.
    const mine = withPartners(partners, [userEmail]);
    const friendEmails = withPartners(partners, myConnections.map(c =>
      normEmail(c.requester_email) === userEmail
        ? normEmail(c.recipient_email)
        : normEmail(c.requester_email)
    )).filter((e) => !mine.includes(e));

    // Where the books are, as far as this member may know (shared/area.ts). Friends too far away
    // to swap books with are left out.
    const { area, places } = placesFor(allLibs, userEmail, friendEmails);
    const whereIs = (b) => { const { far: _far, ...place } = places.get(b.library_id) || { area: '', near: false, near_rank: 3000 }; return place; };
    const friendLibs = allLibs.filter(lib => friendEmails.includes(normEmail(lib.owner_email)) && !places.get(lib.id)?.far);

    const ownerByLibrary = {};
    const names = new Map(allLibs.map((l) => [normEmail(l.owner_email), l.owner_name]));
    friendLibs.forEach((l) => { ownerByLibrary[l.id] = shelfName(partners, (e) => names.get(e), l.owner_email) || l.owner_name; });

    // No limit: Browse searches this list, so a missing book can't be found.
    const [friendBooks, groupBookLists, around] = await Promise.all([
      friendLibs.length > 0
        ? api.asServiceRole.entities.Book.filter({ library_id: { $in: friendLibs.map(l => l.id) } })
        : [],
      Promise.all(memberships.map((m) => groupSharedBooks(api, m.group_id))),
      booksAround(api.asServiceRole.entities, userEmail, allLibs),
    ]);

    const books = [];
    const seen = new Set();
    const groupsOf = new Map(); // every group of this member's that a book can be borrowed in, a friend's too

    friendBooks
      .filter(b => b.status !== 'personal')
      .forEach((b) => {
        seen.add(b.id);
        books.push({
          ...publicBook(b),
          source: 'friend',
          ownerName: publicName(ownerByLibrary[b.library_id] || b.owner_name, 'A friend'),
          ...whereIs(b),
        });
      });

    // Books from the member's lending groups. A friend's book stays a friend
    // book; group membership adds everything else.
    memberships.forEach((membership, i) => {
      groupBookLists[i].forEach((b) => {
        if (places.get(b.library_id)?.far) return;
        if (mine.includes(normEmail(b.owner_email))) return;
        groupsOf.set(b.id, [...(groupsOf.get(b.id) || []), { id: membership.group_id, name: membership.group_name }]);
        if (seen.has(b.id)) return;
        seen.add(b.id);
        books.push({
          ...publicBook(b),
          owner_name: publicName(b.owner_name, ''),
          source: 'group',
          group_id: membership.group_id,
          group_name: membership.group_name,
          ownerName: publicName(b.owner_name, 'A group member'),
          ...whereIs(b),
        });
      });
    });

    books.forEach((b) => { b.groups = groupsOf.get(b.id) || []; });

    around.forEach(({ owner_email: _owner, ...b }) => {
      if (seen.has(b.id)) return;
      seen.add(b.id);
      books.push({ ...b, near_rank: 1000 }); // no finer than "near you"
    });

    return Response.json({
      libraries: friendLibs.map(publicLibrary),
      books,
      area,
      friendCount: myConnections.length,
      groupCount: memberships.length,
      shareNearby: user.share_nearby ?? null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});