// What goes when someone deletes their account. Records that also belong to somebody else
// stay: books they borrowed (the owner still needs to know who has them), finished loans,
// ratings and deposits. So does their unsubscribe choice, which must outlive the account.
import { depositsEnabled, releaseForBook } from '../shared/deposits.js';
import { normEmail } from '../shared/groups.js';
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

export async function deleteAccountData(entities, userEmail) {
  const email = normEmail(userEmail);
  if (!email) throw new Error('No email on this account');
  const libraries = await mine(entities.Library, ['owner_email'], email);
  const inLibraries = async (entity, query = {}) =>
    (libraries.length ? await entity.filter({ library_id: { $in: libraries }, ...query }) : []).map((r) => r.id);

  const books = [...new Set([...await mine(entities.Book, ['owner_email'], email), ...await inLibraries(entities.Book)])];
  // Nobody is left to get these books back, so their deposits can't be charged any more.
  if (depositsEnabled()) for (const id of books) await releaseForBook(entities, id);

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
    ['Reading', 'user_email'],
    ['BookWish', 'user_email'],
  ]) await deleteIds(entities[name], await mine(entities[name], fields, email));
  // The shelves last, so a retry after a failure still finds what was on them.
  await deleteIds(entities.Book, books);
  await deleteIds(entities.Library, libraries);
}
