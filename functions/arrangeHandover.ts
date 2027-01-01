import { admin, createClientFromRequest } from '../server/client.js';
import { say } from '../server/agent/lang.js';
import { depositForRequest, depositsEnabled } from "./shared/deposits.ts";
import { paragraph, strong } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { normEmail, personName } from "./shared/groups.ts";
import { MOST_PLANS, planText, remindedToday, roleIn } from "./shared/handover.ts";
import { BUCKET, deletePhotos, newPhotoPath, ownDraft, photoLink, savePhoto } from "./shared/handoverPhoto.ts";
import { expectAnswer } from "./shared/handoverChecks.ts";
import { keptUntil, mayWarn, wasWarned } from "./shared/pickupLimit.ts";
import { warnBorrower } from "./shared/pickupNotices.ts";
import { keepReminder, onShabbat } from "./shared/shabbat.ts";
import { alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";

const APP_URL = Deno.env.get("APP_URL") || "https://shelf.is";

// How an approved book changes hands (shared/handover.ts): { request_id, action, text, remember, photo }
//   'pickup'  the lender says where the book is waiting
//   'meet'    either of them suggests a time and place
//   'agree'   the other one says that works
//   'photo'   the lender adds a photo of the spot to where they said it is; text is added to it
//   'remind'  the lender has the borrower reminded that it's waiting. Returns sent, as sendLoanReminder
//             With courier: true it offers a courier or cancelling instead, once per request
//   'courier' the borrower would like a courier: the lender is told, and arranges it
//   'warn'    the lender has the borrower told now that the request will be cancelled (shared/pickupLimit.ts)
//   'view'    a link to the photo of the spot, for an hour, and until when the book is kept
//   'not_yet' the book hasn't changed hands (their answer to shared/handoverChecks.ts)
//   'forget'  no request: delete the pickup place we remember for this person
// photo: with 'pickup' and 'photo', { data } (a picture in base64, from the website), the path of
//   one they sent Dewey, or 'keep' for the one that's there
// remember: with 'pickup', keep this place to offer it again for their next book.
// The other person hears about it. The text itself never goes into an email or a notification.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { request_id, action, text, remember, photo, courier } = await req.json();
    if (action === 'forget') {
      await api.asServiceRole.entities.User.update(user.id, { pickup_place: null });
      return Response.json({ pickup_place: null });
    }
    if (!request_id || !['pickup', 'meet', 'agree', 'photo', 'remind', 'courier', 'warn', 'view', 'not_yet'].includes(action)) return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 400 });

    const { LendingRequest, Notification } = api.asServiceRole.entities;
    const lr = await LendingRequest.get(request_id).catch(() => null);
    const role = lr && roleIn(lr, user.email);
    if (!role || (['pickup', 'photo', 'remind', 'warn'].includes(action) && role !== 'lender')) return Response.json({ error: 'Request not found.' }, { status: 404 });
    if (lr.status !== 'approved') return Response.json({ error: 'This request has already been handled.' }, { status: 409 });

    if (action === 'not_yet') {
      const at = new Date().toISOString();
      // From the borrower it means they still want it, so it's kept for them longer.
      const handover_checks = { ...lr.handover_checks, not_yet: at, ...(role === 'borrower' && lr.handover?.how === 'pickup' && { still: at }) };
      await LendingRequest.update(request_id, { handover_checks });
      return Response.json({ handover: lr.handover || null, handover_checks, until: keptUntil({ ...lr, handover_checks }) });
    }

    const photos = admin.storage.from(BUCKET);
    if (action === 'view') return Response.json({ photo_url: await photoLink(photos, lr.handover?.photo), until: keptUntil(lr) });

    const before = lr.handover || null;
    const lender = lr.owner_name || 'The owner';
    const borrower = personName(lr.requester_name, lr.requester_email);
    if (action === 'warn') {
      const until = keptUntil(lr);
      if (wasWarned(lr)) return Response.json({ sent: 'already', until });
      if (!mayWarn(lr)) return Response.json({ sent: 'early', until });
      // The daily job does it once Shabbat is over.
      if (await onShabbat(api.asServiceRole.entities, lr.requester_email)) return Response.json({ sent: 'later', until });
      return Response.json({ sent: await warnBorrower(api, lr), until });
    }
    if (action === 'remind') return Response.json(await remind(api, lr, { lender, user, courier: courier === true }));
    if (action === 'courier') {
      if (role !== 'borrower') return Response.json({ error: 'Request not found.' }, { status: 404 });
      return Response.json(await wantsCourier(api, lr, borrower));
    }
    let plan;
    if (action === 'agree') {
      if (before?.how !== 'meet' || before.by === role || before.agreed) return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
      plan = { ...before, agreed: true };
    } else {
      const adding = action === 'photo';
      if (adding && before?.how !== 'pickup') return Response.json({ error: 'This request has already been handled.' }, { status: 409 });
      const note = planText(text);
      const said = adding ? planText([before.text, note].filter(Boolean).join('\n')) : note;
      if (!said) return Response.json({ error: 'Please write a message first.' }, { status: 400 });
      if ((before?.count || 0) >= MOST_PLANS) return Response.json({ error: 'You have changed this plan many times. Please contact each other directly.' }, { status: 429 });
      const deposit = depositsEnabled() ? await depositForRequest(api.asServiceRole.entities, request_id) : null;
      if (deposit?.status === 'requested') return Response.json({ error: `${borrower} hasn't saved a card for the deposit yet.` }, { status: 409 });
      const at = new Date().toISOString();
      const picture = action === 'meet' || !photo ? null : photo === 'keep' ? before?.photo || null : await storePhoto(photos, photo, user, request_id);
      if (picture === undefined || (adding && !picture)) return Response.json({ error: "That photo couldn't be opened. Please try another." }, { status: 400 });
      const count = (before?.count || 0) + 1;
      plan = adding ? { ...before, text: said, count } : { how: action, by: role, text: said, at, agreed: false, count };
      if (picture) Object.assign(plan, { photo: picture, photo_at: photo === 'keep' ? before.photo_at : at });
    }
    await LendingRequest.update(request_id, { handover: plan });
    if (before?.photo && before.photo !== plan.photo) await deletePhotos(photos, [before.photo]);

    // From here on it's saved, so a message that fails must not look like a failure.
    const pickup_place = action === 'pickup' && remember === true ? { text: plan.text, at: plan.at } : undefined;
    if (pickup_place) await api.asServiceRole.entities.User.update(user.id, { pickup_place }).catch((e) => console.error('pickup place', e?.message));
    const to = role === 'lender' ? lr.requester_email : lr.owner_email;
    const from = role === 'lender' ? lender : borrower;
    const title = lr.book_title || 'the book';
    const kind = action === 'agree' ? 'agreed' : action;
    await Notification.create({ recipient_email: to, type: 'handover', read: false, book_id: lr.book_id, book_title: title, ...notice(kind, from, title) })
      .catch((e) => console.error('handover notification', e?.message));

    const key = `handover_${kind}:${request_id}:${kind === 'photo' ? plan.photo_at : plan.at}`;
    const url = kind === 'pickup' || kind === 'photo' ? await photoLink(photos, plan.photo) : null;
    const spot = url && { url, text: (lang) => say(lang, '📷 This is where it is.') };
    const alerted = kind === 'agreed'
      ? await sendAlert(api, to, 'meet_agreed', [from, title], {
        key,
        recentText: (lang) => [
          say(lang, '✓ {name} said yes to your plan for {title}: {text}', { name: from, title, text: plan.text }),
          role === 'borrower' && say(lang, "Once you've given them the book, tell me and I'll mark it as lent."),
        ].filter(Boolean).join('\n\n'),
      })
      // They have the address already, so the photo comes with a line about it.
      : kind === 'photo'
      ? await sendAlert(api, to, 'pickup_ready', [from, title, request_id], {
        key, photo: spot,
        recentText: (lang) => [say(lang, '📷 {name} sent a photo of where {title} is waiting for you.', { name: from, title }), planText(text)].filter(Boolean).join('\n\n'),
      })
      // Later than a day after their last message, only approved wording arrives, so it has a
      // button instead of the address.
      : await sendAlert(api, to, kind === 'pickup' ? 'pickup_ready' : 'meet_suggested', [from, title, request_id], {
        key, photo: spot, recent: { kind: kind === 'pickup' ? 'handover_pickup' : 'handover_meet', values: [from, title, plan.text, request_id] },
      });
    await email(api, { to, sender: user.email, name: role === 'lender' ? lr.requester_name : lr.owner_name, from, title, kind, alerted })
      .catch((e) => console.error('handover email', e?.message));

    return Response.json({ handover: plan, ...(pickup_place && { pickup_place }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});

// A picture they sent, as a file of this request. undefined when it can't be read.
async function storePhoto(photos, photo, user, request_id) {
  const path = newPhotoPath(request_id);
  try {
    if (typeof photo === 'string') {
      if (!ownDraft(photo, user)) return undefined;
      const { error } = await photos.copy(photo, path);
      if (error) throw new Error(error.message);
      return path;
    }
    // Drawn again, which also drops what phones store inside photos, such as where they were taken.
    const { smallJpeg } = await import('../server/agent/vision.js');
    return await savePhoto(photos, path, await smallJpeg({ data: String(photo.data || '') }));
  } catch (e) {
    console.error('handover photo', e.message);
    return undefined;
  }
}

// "Your book is still waiting": only when the lender asks for it, and at most once a day.
async function remind(api, lr, { lender, user, courier = false }) {
  const { LendingRequest, Notification } = api.asServiceRole.entities;
  const [to, title] = [lr.requester_email, lr.book_title || 'the book'];
  const as = (sent, handover_checks = lr.handover_checks || null) => ({ sent, handover_checks });
  if (lr.handover?.how !== 'pickup') return as(false);
  if (courier ? lr.handover_checks?.courier : remindedToday(lr)) return as('already');
  const now = new Date().toISOString();
  // On Shabbat it waits until that's over (sendAfterShabbat).
  if (await onShabbat(api.asServiceRole.entities, to)) {
    await keepReminder(api.asServiceRole.entities, to, 'arrangeHandover', { at: now, lender: user.email, request_id: lr.id, action: 'remind', ...(courier && { courier }) });
    return as('later');
  }
  const key = `pickup_reminder:${lr.id}:${now}`;
  const values = [lender, title, lr.id];
  if (courier) {
    // Only on WhatsApp, where they can answer it.
    const sent = await sendAlert(api, to, 'courier_offer', [lender, title.split(':')[0].trim(), lr.id], { key: `courier_offer:${lr.id}` });
    if (!sent) return as(false);
    const checks = { ...lr.handover_checks, borrower: lr.handover_checks?.borrower || now, reminded: now, courier: now };
    await LendingRequest.update(lr.id, { handover_checks: checks });
    const [person] = await api.asServiceRole.entities.User.filter({ email: normEmail(to) }, null, 1);
    if (sent === true && person) await expectAnswer(api, person, { step: 'courier', id: lr.id, role: 'borrower', title, who: lender, at: Date.now() });
    return as(true, checks);
  }
  // Until Meta approves the reminder, "it's ready to pick up" says nearly the same.
  const alerted = await sendAlert(api, to, 'pickup_reminder', values, { key }) || await sendAlert(api, to, 'pickup_ready', values, { key });
  const emailed = !alerted && await email(api, { to, sender: user.email, name: lr.requester_name, from: lender, title, kind: 'remind', alerted })
    .catch((e) => console.error('handover email', e?.message));
  if (!alerted && !emailed) return as(false);
  // It asks the same as handoverChecks.ts would, so that question isn't asked again.
  const handover_checks = { ...lr.handover_checks, borrower: lr.handover_checks?.borrower || now, reminded: now };
  await LendingRequest.update(lr.id, { handover_checks });
  await Notification.create({ recipient_email: to, type: 'handover', read: false, book_id: lr.book_id, book_title: title, ...notice('remind', lender, title) })
    .catch((e) => console.error('handover notification', e?.message));
  return as(true, handover_checks);
}

// Asked first to find out whether anyone wants it (Shimon, December 2026): the lender hears about a
// yes, once, and arranges the courier with them.
async function wantsCourier(api, lr, borrower) {
  if (lr.handover?.how !== 'pickup') return { told: false };
  const title = lr.book_title || 'the book';
  if (lr.handover_checks?.courier_wanted) return { told: true };
  await api.asServiceRole.entities.LendingRequest.update(lr.id, { handover_checks: { ...lr.handover_checks, courier_wanted: new Date().toISOString() } });
  await api.asServiceRole.entities.Notification.create({ recipient_email: lr.owner_email, type: 'handover', read: false, book_id: lr.book_id, book_title: title, ...notice('courier', borrower, title) })
    .catch((e) => console.error('handover notification', e?.message));
  await sendAlert(api, lr.owner_email, 'courier_wanted', [borrower, title], {
    key: `courier_wanted:${lr.id}`,
    recentText: (lang) => [
      say(lang, "{name} would like a courier to bring them {title}. I can't book one yet, so please agree on a time and the price with them, and then order it.", { name: borrower, title }),
      lr.requester_phone && say(lang, 'You can also reach {name} at {phone}.', { name: borrower, phone: lr.requester_phone }),
    ].filter(Boolean).join('\n\n'),
  });
  return { told: true };
}

const notice = (kind, name, title) => ({
  courier: { title: 'A courier for your book', message: `${name} would like a courier to bring them "${title}". Please agree on a time and the price with them, and then order it.` },
  photo: { title: 'A photo of where your book is', message: `${name} added a photo of where "${title}" is. See it on your Lending page.` },
  remind: { title: 'Your book is still waiting', message: `${name} is reminding you to pick up "${title}". See where on your Lending page.` },
  pickup: { title: 'Your book is ready to pick up', message: `${name} left "${title}" for you to pick up. See where on your Lending page.` },
  meet: { title: 'A time and place to meet', message: `${name} suggested a time and place to hand over "${title}". See it on your Lending page.` },
  agreed: { title: 'Your plan works', message: `${name} said yes to your time and place for "${title}".` },
}[kind]);

async function email(api, { to, sender, name, from, title, kind, alerted }) {
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey || !(await alsoEmail(api, to, alerted))) return false;
  const { t, subjectLine, renderEmail, greeting } = emailKit(await emailLang(api, to, sender));
  const who = from === 'The owner' ? t('The owner') : from;
  const bold = { name: strong(who), title: strong(title) };
  const { heading, body, cta } = {
    pickup: {
      heading: t("\"{title}\" is ready for you to pick up", { title }),
      body: paragraph(t("{name} left {title} for you to pick up.", bold)) + paragraph(t("Where to find it is on your Lending page. It's not in this email because it can include an address or a door code."), { muted: true, small: true }),
      cta: t("See where to pick it up"),
    },
    photo: {
      heading: t("A photo of where \"{title}\" is", { title }),
      body: paragraph(t("{name} added a photo of where {title} is waiting for you. It's on your Lending page.", bold)),
      cta: t("See where to pick it up"),
    },
    remind: {
      heading: t("\"{title}\" is still waiting for you", { title }),
      body: paragraph(t("{name} asked us to remind you that {title} is waiting for you to pick up.", bold)),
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
  return true;
}
