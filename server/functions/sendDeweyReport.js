// Generated from functions/sendDeweyReport.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { sendEmail } from "../email.js";
import { paragraph, sectionTitle, details, esc } from "../shared/emailLayout.js";
import { emailKit, userLang } from "../shared/emailLanguage.js";
import { hasInbox } from "../shared/whatsappAlerts.js";
import { summarize } from "../shared/deweyReport.js";
import { reminderRun } from "../shared/shabbat.js";
const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
const DAY = 24 * 60 * 60 * 1e3;
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const run = await reminderRun(api, req, "sendDeweyReport");
    const { DeweyEvent, User } = api.asServiceRole.entities;
    const now = Date.now();
    const events = await DeweyEvent.filter({ created_date: { $gte: new Date(now - 7 * DAY).toISOString() } });
    if (!events.length) return Response.json({ sent: 0, messages: 0 });
    const s = summarize(events);
    let sent = 0;
    for (const admin of await User.filter({ role: "admin" })) {
      if (admin.disabled || !hasInbox(admin.email) || await run.skip(admin.email)) continue;
      const { t, renderEmail, list } = emailKit(userLang(admin));
      const lines = (rows) => list(rows.map(([said, n]) => `${esc(said)}${n > 1 ? ` (\xD7${n})` : ""}`));
      const html = renderEmail({
        appUrl,
        preheader: t("What people asked Dewey this week, and where he got stuck."),
        eyebrow: t("Dewey's week"),
        heading: t("What people asked Dewey"),
        bodyHtml: details([
          [t("People"), String(s.people)],
          [t("Messages"), String(s.messages)],
          [t("Books looked for"), String(s.searches)],
          [t("Of those, found"), String(s.found)],
          [t("Borrow requests sent"), String(s.requests)],
          [t("People who added books"), String(s.lenders)],
          [t("Errors"), String(s.failed)]
        ]) + sectionTitle(t("What people told him to do better")) + (s.feedback.length ? lines(s.feedback) : paragraph(t("None this week."))) + sectionTitle(t("Ideas, and things he can't do yet")) + (s.ideas.length ? lines(s.ideas) : paragraph(t("None this week."))) + sectionTitle(t("Messages he didn't understand")) + (s.unclear.length ? lines(s.unclear) : paragraph(t("None this week."))) + sectionTitle(t("Books nobody had")) + (s.missing.length ? lines(s.missing) : paragraph(t("None this week.")))
      });
      await sendEmail({ to: admin.email, subject: t("What people asked Dewey this week"), html });
      sent++;
    }
    return Response.json({ sent, messages: events.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
