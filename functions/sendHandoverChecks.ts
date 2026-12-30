import { admin, createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, strong } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { depositForRequest, depositsEnabled } from "./shared/deposits.ts";
import { normEmail, personName } from "./shared/groups.ts";
import { stillWaiting } from "./shared/handover.ts";
import { checkDue, expectAnswer } from "./shared/handoverChecks.ts";
import { BUCKET } from "./shared/handoverPhoto.ts";
import { pickupStep } from "./shared/pickupLimit.ts";
import { cancelPickup, warnBorrower } from "./shared/pickupNotices.ts";
import { waiting } from "./shared/inviteOnly.ts";
import { onShabbat } from "./shared/shabbat.ts";

const HOUR = 60 * 60 * 1000;

// Once a day: asks whether a book that was promised has changed hands, because people forget to
// say so. Whom and when: shared/handoverChecks.ts. At most one question a day for each person,
// on WhatsApp if they get alerts there, else by email, never both. A book left out for pickup is
// different: its request ends when nobody comes (shared/pickupLimit.ts).
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const db = api.asServiceRole.entities;
    const now = new Date();
    const due = (await db.LendingRequest.filter({ status: 'approved' }, 'created_date', 5000))
      .map((r) => ({ r, step: pickupStep(r, now), role: checkDue(r, now) })).filter((x) => x.step || x.role);
    const ids = [...new Set(due.map(({ r }) => r.book_id))];
    const [books, loans] = ids.length ? await Promise.all([
      db.Book.filter({ id: { $in: ids } }, null, 5000), db.LendingHistory.filter({ book_id: { $in: ids } }, '-created_date', 5000),
    ]) : [[], []];

    let asked = 0;
    const today = new Set();
    let warned = 0;
    let cancelled = 0;
    for (const { r, step, role } of due) {
      try {
        // Lent already, to them or to someone else, or gone: nothing to ask.
        if (books.find((b) => b.id === r.book_id)?.status !== 'available' || !stillWaiting(r, loans)) continue;
        const deposit = depositsEnabled() ? await depositForRequest(db, r.id) : null;
        if (deposit && !['saved', 'cancelled'].includes(deposit.status)) continue; // they wait for a card
        if (step) {
          const people = step === 'cancel' ? [r.requester_email, r.owner_email] : [r.requester_email];
          if ((await Promise.all(people.filter(Boolean).map((e) => onShabbat(db, e, now)))).some(Boolean)) continue; // tomorrow, then
          // They may have answered while this was running.
          const fresh = await db.LendingRequest.get(r.id);
          if (pickupStep(fresh, now) !== step) continue;
          if (step === 'cancel') { await cancelPickup(api, admin.storage.from(BUCKET), fresh); cancelled++; }
          else if (await warnBorrower(api, fresh)) warned++;
          continue;
        }
        const email = normEmail(role === 'lender' ? r.owner_email : r.requester_email);
        if (!email || today.has(email) || await onShabbat(db, email, now)) continue; // tomorrow, then
        const [user] = await db.User.filter({ email }, null, 1);
        const reachable = user ? !user.disabled && !waiting(user) : true;
        const sent = reachable && await ask(api, { r, role, email, user });
        // Someone who can't be reached counts as asked, so the other one is asked next.
        if (!sent && reachable && hasInbox(email)) continue;
        if (sent) { asked++; today.add(email); }
        const { handover_checks } = await db.LendingRequest.get(r.id);
        await db.LendingRequest.update(r.id, { handover_checks: { ...handover_checks, [role]: now.toISOString() } });
      } catch (e) {
        console.error('handover check', e.message);
      }
    }
    return Response.json({ asked, warned, cancelled, due: due.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});

// Returns whether they were asked.
async function ask(api, { r, role, email, user }) {
  const lender = role === 'lender';
  const title = r.book_title || 'the book';
  const nameOf = (t = undefined) => (lender ? personName(r.requester_name, r.requester_email, t) : personName(r.owner_name, r.owner_email, t));
  const alerted = await sendAlert(api, email, lender ? 'handed_over_check' : 'got_book_check', [nameOf(), title, r.id], { key: `handover_check:${r.id}:${role}` });
  if (alerted) {
    if (alerted === true && user) await expectAnswer(api, user, { step: 'check', id: r.id, role, title, who: nameOf(), at: Date.now() });
    return true;
  }
  if (!hasInbox(email) || await shouldSkipEmail(api, email, "transactional")) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
    body: JSON.stringify(buildEmail({ email, fullName: user?.full_name || (lender ? r.owner_name : r.requester_name), lender, title, nameOf, kit: emailKit(userLang(user)) })),
  });
  if (!res.ok) console.error('handover check email', res.status);
  return res.ok;
}

export function buildEmail({ email, fullName, lender, title, nameOf, kit }) {
  const { t, subjectLine, renderEmail, greeting } = kit;
  const name = nameOf(t);
  const heading = lender ? t("Does {name} have \"{title}\" yet?", { name, title }) : t("Do you have \"{title}\" yet?", { title });
  const bold = { name: strong(name), title: strong(title) };
  return {
    from: "Shelf <hello@shelf.is>", to: email, subject: subjectLine(heading),
    html: appendUnsubscribeLink(renderEmail({
      heading,
      bodyHtml: greeting(fullName) + paragraph(lender
        ? t("If you've given {name} the book, mark it as lent on your Lending page, so you both know who has it and when it's due back.", bold)
        : t("If you've picked up {title} from {name}, say so on your Lending page, so you both know who has it and when it's due back.", bold))
        + paragraph(t("Not yet? Then there's nothing you need to do.")),
      cta: { label: t("Go to my Lending page"), url: `${Deno.env.get("APP_URL") || "https://shelf.is"}/dashboard?tab=lending` },
    }), email),
  };
}
