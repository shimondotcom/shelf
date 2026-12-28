// Starting and stopping a shared shelf (what sharing means: household.ts). Used by the website and
// Dewey through functions/shelfPartner.ts.
//
// Only friends can be asked, because a yes shows each of them, and their friends and groups, the
// other's books. The row in shelf_partners: pending -> accepted | declined, and ended afterwards.
import { normEmail, personName } from "./groups.ts";
import { friendsOf } from "./friends.ts";
import { homeShelf } from "./homeShelf.ts";
import { partnerOf, shelfBooks } from "./household.ts";
import { paragraph, strong } from "./emailLayout.ts";
import { emailKit, emailLang } from "./emailLanguage.ts";
import { alsoEmail, channelNote, sendAlert } from "./whatsappAlerts.ts";

const APP_URL = () => Deno.env.get("APP_URL") || "https://shelf.is";
const fail = (error, status) => ({ error, status });
const GONE = "This invitation is no longer there.";
const TAKEN = "One of you already shares a shelf with someone.";

const between = (rows, a, b) => rows.filter((r) => [normEmail(r.inviter_email), normEmail(r.invitee_email)].sort().join(" ") === [normEmail(a), normEmail(b)].sort().join(" "));
const rowsOf = (entities, email) => entities.ShelfPartner.filter({ $or: [{ inviter_email: normEmail(email) }, { invitee_email: normEmail(email) }] }, "-created_date", 200);
const userBy = async (entities, email) => (await entities.User.filter({ email: normEmail(email) }, null, 1))[0] || null;
const nameOf = (user) => personName(user?.full_name || user?.username, user?.email);

const notify = (entities, email, type, title, message) =>
  entities.Notification.create({ recipient_email: normEmail(email), type, title, message, read: false })
    .catch((e) => console.error(`${type} notification`, e.message));

// What the person sees about sharing: { partner, sent, received, twins }
//   partner { name }, sent { id, name } an invitation nobody answered, received [{ id, name }]
//   twins [{ id, title }]: books of their own that the partner has too
export async function sharingStatus(entities, user) {
  const me = normEmail(user.email);
  const rows = await rowsOf(entities, me);
  const other = (r) => (normEmail(r.inviter_email) === me ? r.invitee_email : r.inviter_email);
  const named = async (r) => ({ id: r.id, name: nameOf(await userBy(entities, other(r))) });
  const accepted = rows.find((r) => r.status === "accepted");
  // Whoever asked isn't told about a no: it looks like no answer yet.
  const sent = !accepted && rows.find((r) => normEmail(r.inviter_email) === me && ["pending", "declined"].includes(r.status) && !r.withdrawn);
  const received = accepted ? [] : rows.filter((r) => normEmail(r.invitee_email) === me && r.status === "pending");
  return {
    partner: accepted ? { name: (await named(accepted)).name } : null,
    sent: sent ? await named(sent) : null,
    received: await Promise.all(received.map(named)),
    twins: accepted ? await twins(entities, user) : [],
  };
}

const plain = (s) => String(s || "").toLowerCase().split(":")[0].replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// Their own copies of books the other one has as well. Both may be real, so nothing is removed
// until someone says so.
async function twins(entities, user) {
  const me = normEmail(user.email);
  const books = await shelfBooks(entities, user);
  const theirs = books.filter((b) => normEmail(b.owner_email) !== me);
  return books.filter((b) => normEmail(b.owner_email) === me && b.status !== "checked_out" && theirs.some((o) =>
    (b.isbn && b.isbn === o.isbn) || (plain(b.title) && plain(b.title) === plain(o.title) && (!b.author || !o.author || plain(b.author) === plain(o.author)))))
    .map((b) => ({ id: b.id, title: b.title }));
}

// connection_id: the friendship, so the browser never has to send an address.
// -> { status: "sent" | "accepted", name } | { error, status }
export async function invitePartner(api, user, connectionId) {
  const { entities } = api.asServiceRole;
  const friend = (await friendsOf(api, user.email)).find((f) => f.id === connectionId);
  if (!friend) return fail("You can only share your shelf with a friend on Shelf.", 404);
  const other = await userBy(entities, friend.email);
  if (!other || other.disabled) return fail("They need a Shelf account first.", 409);
  const name = nameOf(other);
  if (await partnerOf(entities, user.email) || await partnerOf(entities, friend.email)) return fail(TAKEN, 409);

  const rows = await rowsOf(entities, user.email);
  const theirs = between(rows, user.email, friend.email).find((r) => r.status === "pending" && normEmail(r.inviter_email) === friend.email);
  if (theirs) return (await answerPartner(api, user, theirs.id, true)); // they had asked first
  // One invitation at a time, so nobody ends up sharing with whoever answers first.
  for (const r of rows.filter((x) => normEmail(x.inviter_email) === normEmail(user.email) && normEmail(x.invitee_email) !== friend.email)) await withdraw(entities, r);

  const mine = between(rows, user.email, friend.email).find((r) => normEmail(r.inviter_email) === normEmail(user.email) && ["pending", "declined"].includes(r.status));
  if (mine) {
    // Asked before. Also after a no, so asking again can't pester anyone.
    if (mine.withdrawn) await entities.ShelfPartner.update(mine.id, { withdrawn: false });
    return { status: "sent", name };
  }
  const row = await entities.ShelfPartner.create({ inviter_email: normEmail(user.email), invitee_email: friend.email, status: "pending", created_by: user.email });
  // Taking it back and asking again within a week doesn't send another message.
  const lately = between(rows, user.email, friend.email).some((r) => normEmail(r.inviter_email) === normEmail(user.email) && Date.now() - new Date(r.created_date).getTime() < 7 * 24 * 60 * 60 * 1000);
  if (!lately) await tellInvited(api, user, other, row);
  return { status: "sent", name };
}

async function tellInvited(api, user, other, row) {
  const { entities } = api.asServiceRole;
  const name = nameOf(user);
  await notify(entities, other.email, "shelf_invite", "Share a shelf?", `${name} wants to share one shelf with you. Answer on My shelf.`);
  const alerted = await sendAlert(api, other.email, "shelf_invite", [name, row.id], { key: `shelf_invite:${row.id}` });
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !(await alsoEmail(api, other.email, alerted))) return;
  const { t, subjectLine, renderEmail, greeting } = emailKit(await emailLang(api, other.email, user.email));
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from: "Shelf <hello@shelf.is>", to: other.email,
      subject: subjectLine(t("{name} wants to share a shelf with you", { name })),
      html: renderEmail({
        preheader: t("{name} would like the two of you to have one shelf on Shelf.", { name }),
        eyebrow: t("Shared shelf"),
        heading: t("One shelf for both of you?"),
        bodyHtml: greeting(other.full_name) +
          paragraph(t("{name} would like the two of you to have one shelf on Shelf.", { name: strong(name) })) +
          paragraph(t("You'd both see all your books, and either of you could add, lend and remove them. {name}'s friends and groups would see your books, your name and your area too. Hidden books, the page you're on and your chats with Dewey stay private.", { name })) +
          paragraph(t("You can stop at any time, and each of you keeps the books you added.")),
        cta: { label: t("Answer on My shelf"), url: `${APP_URL()}/dashboard` },
        footerNote: channelNote(t, alerted),
      }),
    }),
  }).then(async (r) => { if (!r.ok) throw new Error(await r.text()); }).catch((e) => console.error("shelf invite email", e.message));
}

// -> { status: "accepted" | "declined", name } | { error, status }
export async function answerPartner(api, user, id, yes) {
  const { entities } = api.asServiceRole;
  const [row] = await entities.ShelfPartner.filter({ id: String(id) }, null, 1);
  if (!row || normEmail(row.invitee_email) !== normEmail(user.email) || row.status !== "pending" || row.withdrawn) return fail(GONE, 404);
  const inviter = await userBy(entities, row.inviter_email);
  const name = nameOf(inviter);
  if (!yes) {
    await entities.ShelfPartner.update(row.id, { status: "declined" }); // whoever asked isn't told
    return { status: "declined", name };
  }
  if (!inviter || inviter.disabled) return fail(GONE, 404);
  if (await partnerOf(entities, user.email) || await partnerOf(entities, inviter.email)) return fail(TAKEN, 409);
  const saved = await entities.ShelfPartner.update(row.id, { status: "accepted", accepted_at: new Date().toISOString() });
  if (saved.status !== "accepted") return fail(TAKEN, 409); // the database had the last word
  // Whatever else either of them had asked or been asked no longer applies.
  for (const email of [user.email, inviter.email]) {
    for (const r of await rowsOf(entities, email)) if (r.id !== row.id && r.status === "pending") await entities.ShelfPartner.update(r.id, { status: "ended" });
  }
  const mine = nameOf(user);
  await notify(entities, inviter.email, "shelf_joined", "You share a shelf now", `${mine} said yes. You two share one shelf now.`);
  await sendAlert(api, inviter.email, "shelf_joined", [mine], { key: `shelf_joined:${row.id}` });
  return { status: "accepted", name };
}

const withdraw = async (entities, r) => {
  if (r.status === "pending") await entities.ShelfPartner.update(r.id, { status: "ended" });
  else if (r.status === "declined" && !r.withdrawn) await entities.ShelfPartner.update(r.id, { withdrawn: true }); // the no stays
};

export async function cancelInvite(entities, user) {
  for (const r of await rowsOf(entities, user.email)) if (normEmail(r.inviter_email) === normEmail(user.email)) await withdraw(entities, r);
  return { status: "cancelled" };
}

// Each keeps the books they added. Loans the other one was running go back to the book's owner.
export async function stopSharing(api, user, { tell = true } = {}) {
  const { entities } = api.asServiceRole;
  const row = (await rowsOf(entities, user.email)).find((r) => r.status === "accepted");
  if (!row) return { status: "stopped" };
  const other = normEmail(row.inviter_email) === normEmail(user.email) ? normEmail(row.invitee_email) : normEmail(row.inviter_email);
  await giveBack(entities, normEmail(user.email), other);
  await giveBack(entities, other, normEmail(user.email));
  await entities.ShelfPartner.update(row.id, { status: "ended" });
  if (tell) {
    const name = nameOf(user);
    await notify(entities, other, "shelf_ended", "You no longer share a shelf", `${name} stopped sharing a shelf with you. Each of you keeps the books you added.`);
    await sendAlert(api, other, "shelf_ended", [name], { key: `shelf_ended:${row.id}` });
  }
  return { status: "stopped", name: nameOf(await userBy(entities, other)) };
}

// Everything `helper` was doing with `owner`'s books becomes the owner's.
async function giveBack(entities, owner, helper) {
  const person = await userBy(entities, owner);
  const books = await entities.Book.filter({ owner_email: { $in: [...new Set([owner, person?.email].filter(Boolean))] } }, null, 5000);
  const mine = new Map(books.map((b) => [b.id, b]));
  const own = { owner_email: owner, owner_name: person?.full_name || null };
  for (const b of books) {
    if (b.status === "checked_out" && normEmail(b.lent_by_email) === helper) {
      const library_id = b.library_id || (person && (await homeShelf(entities, person)).id);
      for (const h of await entities.LendingHistory.filter({ book_id: b.id, status: "out" })) await entities.LendingHistory.update(h.id, { library_id });
      for (const g of await entities.GuestLoan.filter({ book_id: b.id, status: { $in: ["invited", "handed_over"] } })) await entities.GuestLoan.update(g.id, { ...own, library_id });
      await entities.Book.update(b.id, { lent_by_email: null, owner_name: own.owner_name });
    }
    if (b.status === "personal" && normEmail(b.read_by_email) === helper) {
      // The helper's own note of the page stays with them.
      for (const r of await entities.Reading.filter({ user_email: helper, book_id: b.id })) await entities.Reading.update(r.id, { held: false });
      await entities.Book.update(b.id, { status: "available", read_by_email: null, status_updated_at: new Date().toISOString() });
    }
  }
  const theirs = async (entity, field, query = {}) => (await entity.filter({ [field]: helper, ...query }, null, 5000)).filter((r) => mine.has(r.book_id));
  // A pickup place that was agreed was the helper's, so it's arranged again.
  for (const r of await theirs(entities.LendingRequest, "owner_email", { status: "approved" })) await entities.LendingRequest.update(r.id, { ...own, handover: null });
  for (const r of await theirs(entities.ExtensionRequest, "owner_email", { status: "pending" })) await entities.ExtensionRequest.update(r.id, { owner_email: owner });
  for (const d of await theirs(entities.Deposit, "lender_email", { status: { $nin: ["released", "cancelled", "charged"] } })) await entities.Deposit.update(d.id, { lender_email: owner, lender_name: own.owner_name });
}
