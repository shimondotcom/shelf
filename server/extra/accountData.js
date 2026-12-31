// What goes when someone deletes their account. Records that also belong to somebody else
// stay: books they borrowed (the owner still needs to know who has them), finished loans,
// ratings and deposits. So does their unsubscribe choice, which must outlive the account.
import { depositsEnabled, releaseForBook } from '../shared/deposits.js';
import { dropDamageReports } from '../shared/damage.js';
import { normEmail } from '../shared/groups.js';
import { stopSharing } from '../shared/sharing.js';
import { stripe as stripeApi } from '../shared/stripe.js';

// Stripe statuses with nothing left to charge.
const ENDED = ['canceled', 'incomplete_expired'];

// Ends Shelf Plus at once, so an account that's gone is never charged again. Throws when Stripe
// can't confirm it. The row stays as the payment record. Complimentary Plus has no Stripe id.
export async function endSubscription(entities, email, stripe = stripeApi) {
  const subs = (await entities.Subscription.filter({ user_email: normEmail(email) }))
    .filter((s) => s.stripe_subscription_id && !ENDED.includes(s.status));
  for (const sub of subs) {
    const path = `subscriptions/${sub.stripe_subscription_id}`;
    try {
      await stripe('DELETE', path);
    } catch (e) {
      // It may have ended already without us hearing about it.
      const now = await stripe('GET', path).catch((err) => (err.stripe?.code === 'resource_missing' ? { status: 'canceled' } : null));
      if (!ENDED.includes(now?.status)) throw e;
    }
    await entities.Subscription.update(sub.id, { status: 'canceled' });
  }
}

// Rows naming this person in any of the fields. Stored emails can have capitals, so match
// loosely, then exactly.
async function mine(entity, fields, email) {
  const rows = (await Promise.all(fields.map((f) => entity.filter({ [f]: { $regex: email } })))).flat();
  return [...new Set(rows.filter((r) => fields.some((f) => normEmail(r[f]) === email)).map((r) => r.id))];
}

async function deleteIds(entity, ids) {
  // In batches, because the ids travel in the request's URL.
  for (let i = 0; i < ids.length; i += 100) await entity.deleteMany({ id: { $in: ids.slice(i, i + 100) } });
}

// Run while the person is still a member. A group they were the only admin of goes to whoever
// has been in it longest, who is told inside Shelf. With nobody left in it, it's closed to
// newcomers, because no one could let them in.
export async function handOverGroups(entities, userEmail) {
  const email = normEmail(userEmail);
  for (const id of await mine(entities.GroupMembership, ['user_email'], email)) {
    const [membership] = await entities.GroupMembership.filter({ id });
    if (membership?.status !== 'active' || membership.role !== 'admin') continue;
    const { group_id } = membership;
    const others = (await entities.GroupMembership.filter({ group_id, status: 'active' })).filter((m) => normEmail(m.user_email) !== email);
    if (others.some((m) => m.role === 'admin')) continue;
    const [group] = await entities.LendingGroup.filter({ id: group_id });
    if (!group) continue;
    const since = (m) => new Date(m.joined_at || m.created_date).getTime();
    const [next] = others.sort((a, b) => since(a) - since(b));
    if (next) {
      await entities.GroupMembership.update(next.id, { role: 'admin' });
      await entities.Notification.create({
        recipient_email: next.user_email,
        type: 'group_admin',
        title: "You're now a group admin",
        message: `The admin of "${group.name}" left Shelf. You've been a member the longest, so you're the admin now.`,
        read: false,
      }).catch((e) => console.error('group_admin notification', e.message));
    } else {
      await entities.LendingGroup.update(group_id, { join_link_active: false });
      for (const i of await entities.GroupInvitation.filter({ group_id, status: 'pending' })) await entities.GroupInvitation.update(i.id, { status: 'cancelled' });
    }
  }
  // The new admin isn't made the owner: owned groups count towards the free plan's limit.
  for (const id of await mine(entities.LendingGroup, ['owner_email'], email)) await entities.LendingGroup.update(id, { owner_email: null, owner_name: null });
}

// Covers and pictures Dewey made from their photos (savePicture in server/agent/deps.js).
export async function deleteDeweyPictures(bucket, user) {
  const folder = `agent/${user.id}`;
  for (;;) {
    const { data, error } = await bucket.list(folder, { limit: 100 });
    if (error) throw new Error(error.message);
    if (!data.length) return;
    const { data: gone, error: failed } = await bucket.remove(data.map((f) => `${folder}/${f.name}`));
    if (failed || !gone?.length) throw new Error(failed?.message || 'Could not delete the pictures');
  }
}

export async function deleteAccountData(entities, userEmail) {
  const email = normEmail(userEmail);
  if (!email) throw new Error('No email on this account');
  // A shared shelf first, so loans of the other person's books go back to them.
  const [person] = await entities.User.filter({ email }, null, 1);
  await stopSharing({ asServiceRole: { entities } }, person || { email });

  const libraries = await mine(entities.Library, ['owner_email'], email);
  const inLibraries = async (entity, query = {}) =>
    (libraries.length ? await entity.filter({ library_id: { $in: libraries }, ...query }) : []).map((r) => r.id);

  const books = [...new Set([...await mine(entities.Book, ['owner_email'], email), ...await inLibraries(entities.Book)])];
  // Nobody is left to get these books back, so their deposits can't be charged any more.
  if (depositsEnabled()) for (const id of books) await releaseForBook(entities, id);
  if (depositsEnabled()) await dropDamageReports(entities, email);

  await handOverGroups(entities, email);
  // Loans still open end with the book. Finished ones stay in the borrower's history.
  await deleteIds(entities.LendingHistory, await inLibraries(entities.LendingHistory, { status: 'out' }));
  await deleteIds(entities.Waitlist, await inLibraries(entities.Waitlist));
  for (const [name, ...fields] of [
    ['LendingRequest', 'requester_email', 'owner_email'],
    ['ExtensionRequest', 'owner_email'],
    ['GuestLoan', 'owner_email'],
    ['Waitlist', 'email'],
    ['Connection', 'requester_email', 'recipient_email'],
    ['GroupMembership', 'user_email'],
    ['GroupJoinRequest', 'requester_email'],
    ['Notification', 'recipient_email'],
    ['NotificationQueue', 'recipient_email'],
    ['WhatsappContact', 'user_email'],
    ['WhatsappAlert', 'user_email'],
    ['DeweyEvent', 'user_email'],
    ['DeweyTurn', 'user_email'],
    ['Reading', 'user_email'],
    ['BookWish', 'user_email'],
    ['StickerFind', 'owner_email'],
    ['AssistantLink', 'user_email'],
    ['ShelfPartner', 'inviter_email', 'invitee_email'],
    ['SavedCard', 'user_email'],
    ['KnownPerson', 'lender_email', 'borrower_email'],
  ]) await deleteIds(entities[name], await mine(entities[name], fields, email));
  // The shelves last, so a retry after a failure still finds what was on them.
  await deleteIds(entities.Book, books);
  await deleteIds(entities.Library, libraries);
}
