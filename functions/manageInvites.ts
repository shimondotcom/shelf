import { createClientFromRequest } from '../server/client.js';
import { say } from '../server/agent/lang.js';
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { paragraph } from "./shared/emailLayout.ts";
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { inviteOnly, letIn, refill, waiting } from "./shared/inviteOnly.ts";
import { joinByCode } from "./shared/invites.ts";
import { alsoEmail, sendAlert } from "./shared/whatsappAlerts.ts";

const APP_URL = Deno.env.get("APP_URL") || "https://shelf.is";

async function emailThem(api, user) {
  if (await shouldSkipEmail(api, user.email, "transactional")) return false;
  const { t, subjectLine, renderEmail, greeting } = emailKit(userLang(user));
  await api.asServiceRole.integrations.Core.SendEmail({
    to: user.email,
    subject: subjectLine(t("There's room for you on Shelf")),
    body: appendUnsubscribeLink(renderEmail({
      appUrl: APP_URL,
      preheader: t("You're off the waitlist, and your shelf is ready."),
      eyebrow: t("You're in"),
      heading: t("There's room for you on Shelf"),
      bodyHtml: greeting(user.full_name?.split(' ')[0]) + paragraph(t("You're off the waitlist, and your shelf is ready.")),
      cta: { label: t("Open my shelf"), url: `${APP_URL}/dashboard` },
    }), user.email),
  });
  return true;
}

// The invites part of the admin page, while Shelf is invite-only.
//   { action: "let_in", user_id }   — takes someone off the waitlist and tells them. -> { told }
//   { action: "refill", user_id? }  — invites back to the full number, for one person or
//                                     everyone who has fewer. Nobody is told. -> { refilled }
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const admin = await api.auth.me();
    if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (admin.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
    if (!inviteOnly()) return Response.json({ error: 'Shelf is open to everyone right now.' }, { status: 409 });

    const { action, user_id } = await req.json();
    const entities = api.asServiceRole.entities;

    if (action === 'refill') {
      const users = await entities.User.list();
      const used = users.reduce((n, u) => (u.let_in_by ? n.set(u.let_in_by, (n.get(u.let_in_by) || 0) + 1) : n), new Map());
      let refilled = 0;
      for (const u of users) {
        if ((!user_id || u.id === user_id) && await refill(entities, u, used.get(u.id) || 0)) refilled++;
      }
      return Response.json({ refilled });
    }

    if (action !== 'let_in' || !user_id) return Response.json({ error: 'Unknown action' }, { status: 400 });
    const user = await entities.User.get(String(user_id));
    if (!waiting(user)) return Response.json({ told: false, already: true });
    const code = user.invited_code;
    const inside = await letIn(entities, user, 'admin');
    // The friend or group whose invite they came with.
    if (code) await joinByCode(entities, inside, code).catch((e) => console.error('manageInvites join', e.message));
    // The message asks what they're reading, so Dewey expects a title next.
    const { agent_state } = await entities.User.get(user.id);
    await entities.User.update(user.id, { agent_state: { ...agent_state, reading: { ask: 'start' } } });
    const alerted = await sendAlert(api, user.email, 'let_in', [], {
      key: `let_in:${user.id}`,
      asked: true,
      recentText: (lang) => say(lang, "Good news: there's room for you on Shelf now, so you're off the waitlist 📚 What book are you reading? Text me the title or a photo."),
    });
    const emailed = await alsoEmail(api, user.email, alerted)
      && await emailThem(api, user).catch((e) => { console.error('manageInvites email', e.message); return false; });
    return Response.json({ told: !!alerted || emailed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: error.status || 500 });
  }
});
