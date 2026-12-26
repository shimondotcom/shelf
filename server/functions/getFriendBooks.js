// Generated from functions/getFriendBooks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, groupSharedBooks, publicEmail, publicName } from "../shared/groups.js";
import { publicLibrary } from "../shared/publicShelf.js";
import { placesFor, shelvesFor } from "../shared/area.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = normEmail(user.email);
    const [allConnections, allLibs, memberships] = await Promise.all([
      api.asServiceRole.entities.Connection.list("-created_date", 500),
      api.asServiceRole.entities.Library.list("-created_date", 500),
      api.asServiceRole.entities.GroupMembership.filter({ user_email: userEmail, status: "active" })
    ]);
    const myConnections = allConnections.filter(
      (c) => c.status === "accepted" && (normEmail(c.requester_email) === userEmail || normEmail(c.recipient_email) === userEmail)
    );
    const friendEmails = myConnections.map(
      (c) => normEmail(c.requester_email) === userEmail ? normEmail(c.recipient_email) : normEmail(c.requester_email)
    ).filter(Boolean);
    const where = placesFor(allLibs, userEmail, friendEmails);
    const { area, places } = where;
    const { area_at, shelves } = shelvesFor(allLibs, userEmail, friendEmails, where);
    const whereIs = (b) => {
      const { far: _far, ...place } = places.get(b.library_id) || { area: "", near: false, near_rank: 3e3 };
      return place;
    };
    const friendLibs = allLibs.filter((lib) => friendEmails.includes(normEmail(lib.owner_email)) && !places.get(lib.id)?.far);
    const ownerByLibrary = {};
    friendLibs.forEach((l) => {
      ownerByLibrary[l.id] = l.owner_name;
    });
    const [friendBooks, groupBookLists] = await Promise.all([
      friendLibs.length > 0 ? api.asServiceRole.entities.Book.filter({ library_id: { $in: friendLibs.map((l) => l.id) } }) : [],
      Promise.all(memberships.map((m) => groupSharedBooks(api, m.group_id)))
    ]);
    const books = [];
    const seen = /* @__PURE__ */ new Set();
    friendBooks.filter((b) => b.status !== "personal").forEach((b) => {
      seen.add(b.id);
      const { borrower_email: _be, borrower_name: _bn, created_by: _cb, ...book } = b;
      books.push({
        ...book,
        owner_email: publicEmail(b.owner_email),
        source: "friend",
        ownerName: ownerByLibrary[b.library_id] || b.owner_name || "A friend",
        ...whereIs(b)
      });
    });
    memberships.forEach((membership, i) => {
      groupBookLists[i].forEach((b) => {
        if (seen.has(b.id) || places.get(b.library_id)?.far) return;
        if (normEmail(b.owner_email) === userEmail) return;
        seen.add(b.id);
        const { borrower_email: _be, borrower_name: _bn, created_by: _cb, ...book } = b;
        books.push({
          ...book,
          owner_email: publicEmail(b.owner_email),
          owner_name: publicName(b.owner_name, ""),
          source: "group",
          group_id: membership.group_id,
          group_name: membership.group_name,
          ownerName: publicName(b.owner_name, "A group member"),
          ...whereIs(b)
        });
      });
    });
    return Response.json({
      libraries: friendLibs.map((l) => ({ ...publicLibrary(l), ...shelves.get(l.id) })),
      books,
      area,
      area_at,
      friendCount: myConnections.length,
      groupCount: memberships.length
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
