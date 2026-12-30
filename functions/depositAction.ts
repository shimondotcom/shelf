import { admin, createClientFromRequest } from '../server/client.js';
import { charge, claim, depositsEnabled,  finishCard, reportDamage, reportReturned, settleDamage, startCard, stillOut, useSavedCard, view } from './shared/deposits.ts';
import { BUCKET, canReportDamage, isDamage, storeDamagePhoto } from './shared/damage.ts';
import { deletePhotos, photoLink } from './shared/handoverPhoto.ts';

// One step on a deposit. Body: { deposit_id, action, session_id?, photo?, text? }
//   borrower: start_card -> { url }, finish_card, use_saved_card, returned
//   lender:   cancel (lend without a deposit), claim (the book never came back)
//             before_photo (how the book is when it's lent), damage (it came back damaged: photo
//             and text), withdraw (take that report back)
//   borrower: agree (pay for another copy of a damaged book) or disagree (text)
//   admin:    charge or release, to settle a dispute or a failed charge
//   both of them: photos -> { before, damage }, links that work for an hour
// photo: { data }, a picture in base64.
const WHO = {
  start_card: 'borrower', finish_card: 'borrower', use_saved_card: 'borrower', returned: 'borrower',
  cancel: 'lender', claim: 'lender', before_photo: 'lender', damage: 'lender', withdraw: 'lender', agree: 'borrower', disagree: 'borrower', charge: 'admin', release: 'admin',
};

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!depositsEnabled()) return Response.json({ error: 'Deposits are not turned on here.' }, { status: 400 });

    const { deposit_id, action, session_id, photo, text } = await req.json();
    const entities = api.asServiceRole.entities;
    const email = user.email.toLowerCase();
    const d = deposit_id ? await entities.Deposit.get(deposit_id).catch(() => null) : null;
    const roles = d ? [d.borrower_email === email && 'borrower', d.lender_email === email && 'lender', user.role === 'admin' && 'admin'].filter(Boolean) : [];
    if (!roles.length) return Response.json({ error: 'Deposit not found.' }, { status: 404 });
    const photos = admin.storage.from(BUCKET);
    if (action === 'photos' && roles.some((r) => r !== 'admin')) {
      const [before, damage] = await Promise.all([photoLink(photos, d.before_photo), photoLink(photos, d.damage_photo)]);
      return Response.json({ before, damage });
    }
    if (!Object.hasOwn(WHO, action) || !roles.includes(WHO[action])) {
      return Response.json({ error: 'You can\'t do that with this deposit.' }, { status: 403 });
    }

    const book = await entities.Book.get(d.book_id).catch(() => null);
    const moved = () => Response.json({ error: 'This deposit has already moved on. Refresh the page.' }, { status: 409 });
    let next = d;

    if (action === 'start_card') {
      if (d.status !== 'requested') return moved();
      return Response.json({ url: await startCard(api, d) });
    }
    if (action === 'finish_card') {
      if (d.status === 'requested' && session_id) {
        const done = await finishCard(api, session_id);
        if (done?.id === d.id) next = done;
      }
    }
    if (action === 'use_saved_card') {
      if (d.status !== 'requested') return moved();
      next = await useSavedCard(api, d);
      if (!next) return Response.json({ error: 'There is no saved card to use.' }, { status: 409 });
    }
    if (action === 'returned') {
      if (!['active', 'claimed'].includes(d.status) || isDamage(d) || !stillOut(d, book)) return moved();
      next = await reportReturned(api, d);
    }
    if (action === 'cancel') {
      if (!['requested', 'saved'].includes(d.status)) return moved();
      next = await entities.Deposit.update(d.id, { status: 'cancelled' });
    }
    if (action === 'claim') {
      const r = await claim(api, d, book);
      if (r.error) return Response.json({ error: r.error }, { status: r.status });
      next = r.deposit;
    }
    if (action === 'before_photo' || action === 'damage') {
      const before = action === 'before_photo';
      if (before ? !d.covers_damage || !['saved', 'active'].includes(d.status) : !canReportDamage(d)) return moved();
      if (!before && !photo) return Response.json({ error: 'Please add a photo of the damage.' }, { status: 400 });
      const path = await storeDamagePhoto(photos, photo, d.id);
      if (!path) return Response.json({ error: "That photo couldn't be opened. Please try another." }, { status: 400 });
      if (before) {
        next = await entities.Deposit.update(d.id, { before_photo: path });
        await deletePhotos(photos, [d.before_photo]);
      } else {
        const r = await reportDamage(api, d, { note: text, photo: path });
        if (r.error) return Response.json({ error: r.error }, { status: r.status });
        next = r.deposit;
      }
    }
    if (action === 'agree') {
      if (d.status !== 'claimed' || !isDamage(d)) return moved();
      next = await charge(api, d);
    }
    if (action === 'disagree') {
      if (d.status !== 'claimed' || !isDamage(d)) return moved();
      next = await settleDamage(api, d, text);
    }
    if (action === 'withdraw') {
      if (!['claimed', 'charge_failed'].includes(d.status) || !isDamage(d)) return moved();
      next = await entities.Deposit.update(d.id, { status: 'released', settled_at: new Date().toISOString() });
    }
    if (action === 'charge') {
      if (!['disputed', 'charge_failed'].includes(d.status)) return moved();
      next = await charge(api, d);
    }
    if (action === 'release') {
      if (!['active', 'claimed', 'disputed', 'charge_failed'].includes(d.status)) return moved();
      next = await entities.Deposit.update(d.id, { status: 'released' });
    }
    return Response.json({ deposit: view(next, email, book) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
