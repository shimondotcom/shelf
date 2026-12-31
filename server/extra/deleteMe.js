// Replacement for api.auth.deleteMe(): removes the caller's data, login and profile row.
// If a step fails the login still works, so the person can simply try again.
import { createClientFromRequest, admin } from '../client.js';
import { forgetReporter } from '../shared/bookcaseReports.js';
import { BUCKET, deleteDrafts, deletePhotos } from '../shared/handoverPhoto.js';
import { removeCard } from '../shared/savedCards.js';
import { deletePhotoFile } from '../shared/profilePhoto.js';
import { deleteAccountData, deleteDeweyPictures, endSubscription } from './accountData.js';

export default async (req) => {
  const api = createClientFromRequest(req);
  const me = await api.auth.me();
  if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const { entities } = api.asServiceRole;
  try {
    await endSubscription(entities, me.email);
  } catch (e) {
    console.error('deleteMe: could not end the subscription', e.message);
    return Response.json({ error: "We couldn't cancel your Shelf Plus plan, so nothing was deleted. Try again, or cancel it on your plan page first." }, { status: 502 });
  }
  // Their card is taken out of Stripe too, unless a deposit still needs it.
  if (process.env.STRIPE_SECRET_KEY) await removeCard(entities, me.email, undefined, { leaving: true }).catch((e) => console.error('deleteMe: could not remove the card', e.message));
  const photos = admin.storage.from(BUCKET);
  await forgetReporter(entities, admin.storage, me.email);
  const plans = (await Promise.all(['owner_email', 'requester_email'].map((f) => entities.LendingRequest.filter({ [f]: me.email, status: 'approved' })))).flat();
  await deleteAccountData(entities, me.email);
  await deletePhotos(photos, plans.map((r) => r.handover?.photo));
  await deleteDrafts(photos, me);
  await deleteDeweyPictures(admin.storage.from('covers'), me);
  await deletePhotoFile(admin.storage.from('covers'), me);
  if (me.auth_user_id) {
    const { error } = await admin.auth.admin.deleteUser(me.auth_user_id);
    if (error && error.status !== 404) throw new Error(error.message);
  }
  await entities.User.delete(me.id);
  return Response.json({ deleted: true });
};
