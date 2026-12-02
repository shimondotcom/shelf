// Ported from base44/functions/getFriendBooks/entry.ts — do not edit by hand.
import { createClientFromRequest } from "../base44.js";
import { normEmail, groupSharedBooks } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = normEmail(user.email);
    const allConnections = await base44.asServiceRole.entities.Connection.list("-created_date", 500);
    const myConnections = allConnections.filter(
      (c) => c.status === "accepted" && (normEmail(c.requester_email) === userEmail || normEmail(c.recipient_email) === userEmail)
    );
    const friendEmails = myConnections.map(
      (c) => normEmail(c.requester_email) === userEmail ? normEmail(c.recipient_email) : normEmail(c.requester_email)
    ).filter(Boolean);
    const allLibs = await base44.asServiceRole.entities.Library.list("-created_date", 500);
    const friendLibs = allLibs.filter((lib) => friendEmails.includes(normEmail(lib.owner_email)));
    const ownerByLibrary = {};
    friendLibs.forEach((l) => {
      ownerByLibrary[l.id] = l.owner_name;
    });
    const books = [];
    const seen = /* @__PURE__ */ new Set();
    if (friendLibs.length > 0) {
      const libIds = friendLibs.map((l) => l.id);
      const allBooks = await base44.asServiceRole.entities.Book.list("-created_date", 500);
      allBooks.filter((b) => libIds.includes(b.library_id) && b.status !== "personal").forEach((b) => {
        seen.add(b.id);
        books.push({
          ...b,
          source: "friend",
          ownerName: ownerByLibrary[b.library_id] || b.owner_name || "A friend"
        });
      });
    }
    const memberships = await base44.asServiceRole.entities.GroupMembership.filter({
      user_email: userEmail,
      status: "active"
    });
    for (const membership of memberships) {
      const groupBooks = await groupSharedBooks(base44, membership.group_id);
      groupBooks.forEach((b) => {
        if (seen.has(b.id)) return;
        if (normEmail(b.owner_email) === userEmail) return;
        seen.add(b.id);
        books.push({
          ...b,
          source: "group",
          group_name: membership.group_name,
          ownerName: b.owner_name || "A group member"
        });
      });
    }
    return Response.json({
      libraries: friendLibs,
      books,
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
