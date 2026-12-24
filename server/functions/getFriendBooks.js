// Generated from functions/getFriendBooks.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, groupSharedBooks, publicEmail, publicName } from "../shared/groups.js";
import { publicLibrary } from "../shared/publicShelf.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const userEmail = normEmail(user.email);
    const allConnections = await api.asServiceRole.entities.Connection.list("-created_date", 500);
    const myConnections = allConnections.filter(
      (c) => c.status === "accepted" && (normEmail(c.requester_email) === userEmail || normEmail(c.recipient_email) === userEmail)
    );
    const friendEmails = myConnections.map(
      (c) => normEmail(c.requester_email) === userEmail ? normEmail(c.recipient_email) : normEmail(c.requester_email)
    ).filter(Boolean);
    const allLibs = await api.asServiceRole.entities.Library.list("-created_date", 500);
    const friendLibs = allLibs.filter((lib) => friendEmails.includes(normEmail(lib.owner_email)));
    const ownerByLibrary = {};
    friendLibs.forEach((l) => {
      ownerByLibrary[l.id] = l.owner_name;
    });
    const books = [];
    const seen = /* @__PURE__ */ new Set();
    if (friendLibs.length > 0) {
      const libIds = friendLibs.map((l) => l.id);
      const friendBooks = await api.asServiceRole.entities.Book.filter({ library_id: { $in: libIds } });
      friendBooks.filter((b) => b.status !== "personal").forEach((b) => {
        seen.add(b.id);
        const { borrower_email: _be, borrower_name: _bn, created_by: _cb, ...book } = b;
        books.push({
          ...book,
          owner_email: publicEmail(b.owner_email),
          source: "friend",
          ownerName: ownerByLibrary[b.library_id] || b.owner_name || "A friend"
        });
      });
    }
    const memberships = await api.asServiceRole.entities.GroupMembership.filter({
      user_email: userEmail,
      status: "active"
    });
    for (const membership of memberships) {
      const groupBooks = await groupSharedBooks(api, membership.group_id);
      groupBooks.forEach((b) => {
        if (seen.has(b.id)) return;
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
          ownerName: publicName(b.owner_name, "A group member")
        });
      });
    }
    return Response.json({
      libraries: friendLibs.map(publicLibrary),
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
