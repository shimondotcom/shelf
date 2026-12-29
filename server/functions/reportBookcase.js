// Generated from functions/reportBookcase.ts by scripts/port-functions.mjs. Do not edit by hand.
import { admin, createClientFromRequest } from "../client.js";
import { allBookcases, findBookcase, metersBetween, publicBookcase } from "../shared/bookcases.js";
import { decide, judge, line, nearest, newPath, REASONS, REPORTS_A_DAY, SAME, savePending, spotOf } from "../shared/bookcaseReports.js";
import { normEmail } from "../shared/groups.js";
const WRONG = "Something went wrong. Please try again.";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { kind, bookcase_id, photo, at, reason, note, place, lang } = await req.json().catch(() => ({}));
    const { entities } = api.asServiceRole;
    const E = entities.BookcaseReport;
    const reporter_email = normEmail(user.email);
    let about;
    if (kind === "new") {
      const spot = spotOf(place);
      about = { address: line(place?.address, 80), city: line(place?.city, 60), ...spot };
      if (!spot || !about.address || !about.city) return Response.json({ error: "Please say where it is." }, { status: 400 });
    } else {
      about = ["photo", "gone"].includes(kind) && typeof bookcase_id === "string" ? await findBookcase(api, bookcase_id) : null;
      if (!about || about.gone) return Response.json({ error: WRONG }, { status: 400 });
      if (kind === "photo" ? !photo : !REASONS.includes(reason)) return Response.json({ error: WRONG }, { status: 400 });
    }
    const today = await E.filter({ reporter_email, created_date: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1e3).toISOString() } });
    if (today.length >= REPORTS_A_DAY) return Response.json({ error: "That's a lot for one day, thank you! Please continue tomorrow." }, { status: 429 });
    if (kind === "gone" && (await E.filter({ reporter_email, bookcase_id, kind, status: "waiting" })).length) return Response.json({ status: "waiting" });
    if (kind === "new") {
      const near = nearest(await allBookcases(api), about);
      if (near && near.meters <= SAME) return Response.json({ status: "exists", bookcase: near.b });
    }
    let jpeg = null;
    if (photo) {
      try {
        const { smallJpeg } = await import("../agent/vision.js");
        jpeg = await smallJpeg({ data: String(photo) });
      } catch (e) {
        console.error("bookcase photo", e.message);
        return Response.json({ error: "That photo couldn't be opened. Please try another." }, { status: 400 });
      }
    }
    const { blurFaces, lookAtPhoto, lookAtReport } = await import("../agent/bookcaseLook.js");
    const taken = jpeg && spotOf(at);
    const meters = taken ? Math.round(metersBetween(taken, about)) : null;
    const words = line(note, 300);
    let verdict;
    let result;
    const seen = kind !== "gone" && jpeg ? await lookAtPhoto(jpeg, { lang, place: { address: about.address || about.address_he || "", city: about.city || about.city_he || "" }, typed: kind === "new", earlier: about.photo }) : jpeg ? await blurFaces(jpeg) : null;
    if (seen) jpeg = seen.jpeg;
    if (kind === "gone") {
      verdict = await lookAtReport({ reason, note: words, photo_attached: !!jpeg, photo_metres_away: meters }, jpeg);
      result = { status: "waiting", why: "" };
    } else if (jpeg) {
      verdict = seen.look;
      result = judge(verdict, meters);
    } else {
      result = { status: "waiting", why: "no_photo" };
    }
    const id = kind === "new" ? `b${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}` : bookcase_id;
    const photo_path = jpeg && result.why !== "unsuitable" ? newPath(id) : null;
    if (photo_path) await savePending(admin.storage, photo_path, jpeg);
    const mine = user.role === "admin" && result.status === "waiting";
    const report = await E.create({
      bookcase_id: id,
      kind,
      reporter_email,
      photo_path,
      ...kind === "new" && { place: about },
      ...kind === "gone" && { reason: [reason, words].filter(Boolean).join(": ") },
      verdict: { ...verdict, tell: void 0, ...meters !== null && { meters }, result: result.why },
      status: result.status === "declined" ? "declined" : "waiting",
      ...result.status === "declined" && { decided_by: "ai", decided_at: (/* @__PURE__ */ new Date()).toISOString() }
    });
    if (result.status === "approved" || mine) {
      await decide(entities, admin.storage, report.id, "approved", mine ? user.id : "ai");
      const now = await findBookcase(api, id);
      return Response.json({ status: "approved", bookcase: now && { ...publicBookcase(now), ...now.gone && { gone: true } } });
    }
    return Response.json(result.status === "declined" ? { status: "declined", why: result.why, tell: result.why === "unsuitable" ? "" : verdict.tell || "" } : { status: "waiting" });
  } catch (error) {
    console.error("reportBookcase", error);
    return Response.json({ error: WRONG }, { status: 500 });
  }
});
export {
  stdin_default as default
};
