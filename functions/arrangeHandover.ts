import { createClientFromRequest } from '../server/client.js';
import { say } from '../server/agent/lang.js';
import { depositForRequest, depositsEnabled } from "./shared/deposits.ts";
import { paragraph, strong } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { personName } from "./shared/groups.ts";
import { MOST_PLANS, planText, roleIn } from "./shared/handover.ts";
import { alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";

const APP_URL = Deno.env.get("APP_URL") || "https://shelf.is";

// How an approved book changes hands (shared/handover.ts): { request_id, action, text, remember }
//   'pickup'  the lender says where the book is waiting
//   'meet'    either of them suggests a time and place
//   'agree'   the other one says that works
//   'not_yet' the book hasn't changed hands (their answer to shared/handoverChecks.ts)
//   'forget'  no request: delete the pickup place we remember for this person
// remember: with 'pickup', keep this place to offer it again for their next book.
// The other person hears about it. The text itself never goes into an email or a notification.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { request_id, action, text, remember } = await req.json();
    if (action === 'forget') {
      await api.asServiceRole.entities.User.update(user.id, { pickup_place: null });
      return Response.json({ pickup_place: null });
    }
    if (!request_id || !['pickup', 'meet', 'agree', 'not_yet'].includes(action)) return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 400 });

    const { LendingRequest, Notification } = api.asServiceRole.entities;
    const lr = await LendingRequest.get(request_id).catch(() => null);
    const role = lr && roleIn(lr, user.email);
    if (!role || (action === 'pickup' && role !== 'lender')) return Response.json({ error: 'Request not found.' }, { status: 404 });
    if (lr.status !== 'approved') return Response.json({ error: 'This request has already been handled.' }, { status: 409 });

    if (action === 'not_yet') {
      await LendingRequest.update(request_id, { handover_checks: { ...lr.handover_checks, not_yet: new Date().toISOString() } });
      return Response.json({ handover: lr.handover || null });
    }

    const before = lr.handover || null;
    const lender = lr.owner_name || 'The owner';
    const borrower = personName(lr.requester_name, lr.requester_email);
    let plan;
    if (action === 'agree') {
      if (before?.how !== 'meet' || before.by === role || before.agreed) return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
      plan = { ...before, agreed: true };
    } else {
      const said = planText(text);
      if (!said) return Response.json({ error: 'Please write a message first.' }, { status: 400 });
      if ((before?.count || 0) >= MOST_PLANS) return Response.json({ error: 'You have changed this plan many times. Please contact each other directly.' }, { status: 429 });
      const deposit = depositsEnabled() ? await depositForRequest(api.asServiceRole.entities, request_id) : null;
      if (deposit?.status === 'requested') return Response.json({ error: `${borrower} hasn't saved a card for the deposit yet.` }, { status: 409 });
      plan = { how: action, by: role, text: said, at: new Date().toISOString(), agreed: false, count: (before?.count || 0) + 1 };
    }
    await LendingRequest.update(request_id, { handover: plan });

    // From here on it's saved, so a message that fails must not look like a failure.
    const pickup_place = action === 'pickup' && remember === true ? { text: plan.text, at: plan.at } : undefined;
    if (pickup_place) await api.asServiceRole.entities.User.update(user.id, { pickup_place }).catch((e) => console.error('pickup place', e?.message));
    const to = role === 'lender' ? lr.requester_email : lr.owner_email;
    const from = role === 'lender' ? lender : borrower;
    const title = lr.book_title || 'the book';
    const kind = action === 'agree' ? 'agreed' : action;
    await Notification.create({ recipient_email: to, type: 'handover', read: false, book_id: lr.book_id, book_title: title, ...notice(kind, from, title) })
      .catch((e) => console.error('handover notification', e?.message));

    const key = `handover_${kind}:${request_id}:${plan.at}`;
    const alerted = kind === 'agreed'
      ? await sendAlert(api, to, 'meet_agreed', [from, title], {
        key,
        recentText: (lang) => [
          say(lang, '✓ {name} said yes to your plan for {title}: {text}', { name: from, title, text: plan.text }),
          role === 'borrower' && say(lang, "Once you've given them the book, tell me and I'll mark it as lent."),
        ].filter(Boolean).join('\n\n'),
      })
      // Later than a day after their last message, only approved wording arrives, so it has a
      // button instead of the address.
      : await sendAlert(api, to, kind === 'pickup' ? 'pickup_ready' : 'meet_suggested', [from, title, request_id], {
        key, recent: { kind: kind === 'pickup' ? 'handover_pickup' : 'handover_meet', values: [from, title, plan.text, request_id] },
      });
    await email(api, { to, sender: user.email, name: role === 'lender' ? lr.requester_name : lr.owner_name, from, title, kind, alerted })
      .catch((e) => console.error('handover email', e?.message));

    return Response.json({ handover: plan, ...(pickup_place && { pickup_place }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});

const notice = (kind, name, title) => ({
  pickup: { title: 'Your book is ready to pick up', message: `${name} left "${title}" for you to pick up. See where on your Lending page.` },
  meet: { title: 'A time and place to meet', message: `${name} suggested a time and place to hand over "${title}". See it on your Lending page.` },
  agreed: { title: 'Your plan works', message: `${name} said yes to your time and place for "${title}".` },
}[kind]);

async function email(api, { to, sender, name, from, title, kind, alerted }) {
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey || !(await alsoEmail(api, to, alerted))) return;
  const { t, subjectLine, renderEmail, greeting } = emailKit(await emailLang(api, to, sender));
  const who = from === 'The owner' ? t('The owner') : from;
  const bold = { name: strong(who), title: strong(title) };
  const { heading, body, cta } = {
    pickup: {
      heading: t("\"{title}\" is ready for you to pick up", { title }),
      body: paragraph(t("{name} left {title} for you to pick up.", bold)) + paragraph(t("Where to find it is on your Lending page. It's not in this email because it can include an address or a door code."), { muted: true, small: true }),
      cta: t("See where to pick it up"),
    },
    meet: {
      heading: t("A time and place to hand over \"{title}\"", { title }),
      body: paragraph(t("{name} suggested a time and place to hand over {title}. Say whether it works for you, or suggest another.", bold)),
      cta: t("See the suggestion"),
    },
    agreed: {
      heading: t("{name} said yes to your plan", { name: who }),
      body: paragraph(t("The time and place you suggested for handing over {title} work for {name}.", bold)),
      cta: t("See the plan"),
    },
  }[kind];
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Shelf <hello@shelf.is>', to: [to], subject: subjectLine(heading),
      html: renderEmail({ heading, bodyHtml: greeting(name) + body, cta: { label: cta, url: `${APP_URL}/dashboard?tab=lending` }, footerNote: channelNote(t, alerted) }),
    }),
  });
  if (!res.ok) throw new Error(`Resend error: ${res.status}`);
}
