import { createClientFromRequest } from '../server/client.js';
import { normEmail, groupSharedBooks, publicEmail, publicName } from "./shared/groups.ts";
import { publicLibrary } from "./shared/publicShelf.ts";
import { placesFor, shelvesFor } from "./shared/area.ts";

// Everything the signed-in member can borrow: books on friends' shelves plus
// books their lending groups share. Each book says where it comes from, so a
// group book never looks like it needs a friendship first.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const userEmail = normEmail(user.email);

    // Everything here that doesn't depend on something else is fetched at the same time:
    // people wait for this list when they open Shelf.
    const [allConnections, allLibs, memberships] = await Promise.all([
      api.asServiceRole.entities.Connection.list('-created_date', 500),
      api.asServiceRole.entities.Library.list('-created_date', 500),
      api.asServiceRole.entities.GroupMembership.filter({ user_email: userEmail, status: 'active' }),
    ]);

    // Accepted connections, both directions.
    const myConnections = allConnections.filter(c =>
      c.status === 'accepted' && (
        normEmail(c.requester_email) === userEmail ||
        normEmail(c.recipient_email) === userEmail
      )
    );

    const friendEmails = myConnections.map(c =>
      normEmail(c.requester_email) === userEmail
        ? normEmail(c.recipient_email)
        : normEmail(c.requester_email)
    ).filter(Boolean);

    // Where the books are, as far as this member may know (shared/area.ts). Friends too far away
    // to swap books with are left out.
    const where = placesFor(allLibs, userEmail, friendEmails);
    const { area, places } = where;
    const { area_at, shelves } = shelvesFor(allLibs, userEmail, friendEmails, where);
    const whereIs = (b) => { const { far: _far, ...place } = places.get(b.library_id) || { area: '', near: false, near_rank: 3000 }; return place; };
    const friendLibs = allLibs.filter(lib => friendEmails.includes(normEmail(lib.owner_email)) && !places.get(lib.id)?.far);

    const ownerByLibrary = {};
    friendLibs.forEach((l) => { ownerByLibrary[l.id] = l.owner_name; });

    // No limit: Browse searches this list, so a missing book can't be found.
    const [friendBooks, groupBookLists] = await Promise.all([
      friendLibs.length > 0
        ? api.asServiceRole.entities.Book.filter({ library_id: { $in: friendLibs.map(l => l.id) } })
        : [],
      Promise.all(memberships.map((m) => groupSharedBooks(api, m.group_id))),
    ]);

    const books = [];
    const seen = new Set();

    friendBooks
      .filter(b => b.status !== 'personal')
      .forEach((b) => {
        seen.add(b.id);
        const { borrower_email: _be, borrower_name: _bn, created_by: _cb, ...book } = b;
        books.push({
          ...book,
          owner_email: publicEmail(b.owner_email),
          source: 'friend',
          ownerName: ownerByLibrary[b.library_id] || b.owner_name || 'A friend',
          ...whereIs(b),
        });
      });

    // Books from the member's lending groups. A friend's book stays a friend
    // book; group membership adds everything else.
    memberships.forEach((membership, i) => {
      groupBookLists[i].forEach((b) => {
        if (seen.has(b.id) || places.get(b.library_id)?.far) return;
        if (normEmail(b.owner_email) === userEmail) return;
        seen.add(b.id);
        const { borrower_email: _be, borrower_name: _bn, created_by: _cb, ...book } = b;
        books.push({
          ...book,
          owner_email: publicEmail(b.owner_email),
          owner_name: publicName(b.owner_name, ''),
          source: 'group',
          group_id: membership.group_id,
          group_name: membership.group_name,
          ownerName: publicName(b.owner_name, 'A group member'),
          ...whereIs(b),
        });
      });
    });

    return Response.json({
      libraries: friendLibs.map((l) => ({ ...publicLibrary(l), ...shelves.get(l.id) })),
      books,
      area,
      area_at,
      friendCount: myConnections.length,
      groupCount: memberships.length,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});