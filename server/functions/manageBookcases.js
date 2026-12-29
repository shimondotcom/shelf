// Generated from functions/manageBookcases.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { aboutOf, BUCKET, decide } from "../shared/bookcaseReports.js";
import { normEmail, personName } from "../shared/groups.js";
const LOG = 50;
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Admins only" }, { status: 403 });
    const { entities } = api.asServiceRole;
    const { action, id } = await req.json().catch(() => ({}));
    if (action) {
      const answer = { approve: "approved", decline: "declined" }[action];
      if (!answer || !id) return Response.json({ error: "Invalid request" }, { status: 400 });
      if (await decide(entities, admin.storage, id, answer, user.id) === "gone") return Response.json({ error: "Not found" }, { status: 404 });
    }
    const [waiting, decided] = await Promise.all([
      entities.BookcaseReport.filter({ status: "waiting" }, "created_date", 100),
      entities.BookcaseReport.filter({ status: { $in: ["approved", "declined"] } }, "-decided_at", LOG)
    ]);
    const rows = [...waiting, ...decided];
    const people = new Map((rows.length ? await entities.User.filter({ email: { $in: [...new Set(rows.map((r) => r.reporter_email))] } }) : []).map((u) => [normEmail(u.email), u]));
    const paths = rows.filter((r) => r.photo_path && !r.photo).map((r) => r.photo_path);
    const { data: links } = paths.length ? await admin.storage.from(BUCKET).createSignedUrls(paths, 60 * 60) : { data: [] };
    const linkOf = new Map((links || []).map((l) => [l.path, l.signedUrl]));
    const view = async (r) => ({
      id: r.id,
      kind: r.kind,
      bookcase: await aboutOf(api, r),
      reason: r.reason || "",
      verdict: r.verdict || null,
      status: r.status,
      by_ai: r.decided_by === "ai",
      at: r.decided_at || r.created_date,
      photo: r.photo || linkOf.get(r.photo_path) || null,
      from: personName(people.get(normEmail(r.reporter_email))?.full_name, r.reporter_email),
      // A declined photo can still go on the map while we have it.
      can_approve: r.kind !== "photo" || !!r.photo_path
    });
    const [open, log] = await Promise.all([waiting, decided].map((list) => Promise.all(list.map(view))));
    return Response.json({ waiting: open, log });
  } catch (error) {
    console.error("manageBookcases", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
