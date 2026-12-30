// Generated from functions/getFriendBooks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, groupSharedBooks, publicName } from "../shared/groups.js";
import { publicBook, publicLibrary } from "../shared/publicShelf.js";
import { placesFor } from "../shared/area.js";
import { booksAround } from "../shared/nearby.js";
import { allPartners, shelfName, withPartners } from "../shared/household.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = normEmail(user.email);
    const [allConnections, allLibs, memberships, partners] = await Promise.all([
      api.asServiceRole.entities.Connection.list("-created_date", 500),
      api.asServiceRole.entities.Library.list("-created_date", 500),
      api.asServiceRole.entities.GroupMembership.filter({ user_email: userEmail, status: "active" }),
      allPartners(api.asServiceRole.entities)
    ]);
    const myConnections = allConnections.filter(
      (c) => c.status === "accepted" && (normEmail(c.requester_email) === userEmail || normEmail(c.recipient_email) === userEmail)
    );
    const mine = withPartners(partners, [userEmail]);
    const friendEmails = withPartners(partners, myConnections.map(
      (c) => normEmail(c.requester_email) === userEmail ? normEmail(c.recipient_email) : normEmail(c.requester_email)
    )).filter((e) => !mine.includes(e));
    const { area, places } = placesFor(allLibs, userEmail, friendEmails);
    const whereIs = (b) => {
      const { far: _far, ...place } = places.get(b.library_id) || { area: "", near: false, near_rank: 3e3 };
      return place;
    };
    const friendLibs = allLibs.filter((lib) => friendEmails.includes(normEmail(lib.owner_email)) && !places.get(lib.id)?.far);
    const ownerByLibrary = {};
    const names = new Map(allLibs.map((l) => [normEmail(l.owner_email), l.owner_name]));
    friendLibs.forEach((l) => {
      ownerByLibrary[l.id] = shelfName(partners, (e) => names.get(e), l.owner_email) || l.owner_name;
    });
    const [friendBooks, groupBookLists, around] = await Promise.all([
      friendLibs.length > 0 ? api.asServiceRole.entities.Book.filter({ library_id: { $in: friendLibs.map((l) => l.id) } }) : [],
      Promise.all(memberships.map((m) => groupSharedBooks(api, m.group_id))),
      booksAround(api.asServiceRole.entities, userEmail, allLibs)
    ]);
    const books = [];
    const seen = /* @__PURE__ */ new Set();
    const groupsOf = /* @__PURE__ */ new Map();
    friendBooks.filter((b) => b.status !== "personal").forEach((b) => {
      seen.add(b.id);
      books.push({
        ...publicBook(b),
        source: "friend",
        ownerName: publicName(ownerByLibrary[b.library_id] || b.owner_name, "A friend"),
        ...whereIs(b)
      });
    });
    memberships.forEach((membership, i) => {
      groupBookLists[i].forEach((b) => {
        if (places.get(b.library_id)?.far) return;
        if (mine.includes(normEmail(b.owner_email))) return;
        groupsOf.set(b.id, [...groupsOf.get(b.id) || [], { id: membership.group_id, name: membership.group_name }]);
        if (seen.has(b.id)) return;
        seen.add(b.id);
        books.push({
          ...publicBook(b),
          owner_name: publicName(b.owner_name, ""),
          source: "group",
          group_id: membership.group_id,
          group_name: membership.group_name,
          ownerName: publicName(b.owner_name, "A group member"),
          ...whereIs(b)
        });
      });
    });
    books.forEach((b) => {
      b.groups = groupsOf.get(b.id) || [];
    });
    around.forEach(({ owner_email: _owner, ...b }) => {
      if (seen.has(b.id)) return;
      seen.add(b.id);
      books.push({ ...b, near_rank: 1e3 });
    });
    return Response.json({
      libraries: friendLibs.map(publicLibrary),
      books,
      area,
      friendCount: myConnections.length,
      groupCount: memberships.length,
      shareNearby: user.share_nearby ?? null
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
