import { createClientFromRequest } from '../server/client.js';
import { sendEmail } from '../server/email.js';
import { paragraph, sectionTitle, details, esc } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { hasInbox } from "./shared/whatsappAlerts.ts";

const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
const DAY = 24 * 60 * 60 * 1000;
const MOST = 25;

// Ideas, with how many different people had each one.
const byPeople = (rows) => tally([...new Map(rows.map((e) => [`${e.user_email} ${(e.wanted || e.said || "").toLowerCase()}`, e])).values()]);

// The same words from several people count once, with how often: [["piranesi", 3], …].
export function tally(rows) {
  const seen = new Map();
  for (const { said: words, wanted } of rows) {
    const said = wanted || words;
    if (!said) continue;
    const key = said.toLowerCase().replace(/[?.!\s]+$/, "");
    const entry = seen.get(key) || [said, 0];
    entry[1]++;
    seen.set(key, entry);
  }
  return [...seen.values()].sort((a, b) => b[1] - a[1]).slice(0, MOST);
}

export function summarize(events) {
  const people = (...kinds) => new Set(events.filter((e) => !kinds.length || kinds.includes(e.kind)).map((e) => e.user_email)).size;
  const of = (...kinds) => events.filter((e) => kinds.includes(e.kind));
  return {
    messages: events.length,
    people: people(),
    searches: of("find_free", "find_lent", "find_none").length,
    found: of("find_free", "find_lent").length,
    requests: of("borrow_request").length,
    lenders: people("added_books"),
    failed: of("error").length,
    feedback: tally(of("complaint", "expected")),
    ideas: byPeople(of("suggestion")),
    unclear: tally(of("unclear")),
    missing: tally(of("find_none")),
  };
}

// Mondays: what people asked Dewey last week, what he didn't understand and which books
// nobody had, to the admins. Nobody is named.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { DeweyEvent, User } = api.asServiceRole.entities;
    const now = Date.now();
    const events = await DeweyEvent.filter({ created_date: { $gte: new Date(now - 7 * DAY).toISOString() } });
    if (!events.length) return Response.json({ sent: 0, messages: 0 });
    const s = summarize(events);

    let sent = 0;
    for (const admin of await User.filter({ role: "admin" })) {
      if (admin.disabled || !hasInbox(admin.email)) continue;
      const { t, renderEmail, list } = emailKit(userLang(admin));
      const lines = (rows) => list(rows.map(([said, n]) => `${esc(said)}${n > 1 ? ` (×${n})` : ""}`));
      const html = renderEmail({
        appUrl,
        preheader: t("What people asked Dewey this week, and where he got stuck."),
        eyebrow: t("Dewey's week"),
        heading: t("What people asked Dewey"),
        bodyHtml:
          details([
            [t("People"), String(s.people)],
            [t("Messages"), String(s.messages)],
            [t("Books looked for"), String(s.searches)],
            [t("Of those, found"), String(s.found)],
            [t("Borrow requests sent"), String(s.requests)],
            [t("People who added books"), String(s.lenders)],
            [t("Errors"), String(s.failed)],
          ]) +
          sectionTitle(t("What people told him to do better")) +
          (s.feedback.length ? lines(s.feedback) : paragraph(t("None this week."))) +
          sectionTitle(t("Ideas, and things he can't do yet")) +
          (s.ideas.length ? lines(s.ideas) : paragraph(t("None this week."))) +
          sectionTitle(t("Messages he didn't understand")) +
          (s.unclear.length ? lines(s.unclear) : paragraph(t("None this week."))) +
          sectionTitle(t("Books nobody had")) +
          (s.missing.length ? lines(s.missing) : paragraph(t("None this week."))),
      });
      await sendEmail({ to: admin.email, subject: t("What people asked Dewey this week"), html });
      sent++;
    }
    return Response.json({ sent, messages: events.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
