import { createClientFromRequest } from '../server/client.js';
import { activeMembership, personName, publicEmail } from "./shared/groups.ts";
import { goalOf } from "./shared/groupGoal.ts";
import { callout, esc, paragraph, strong } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { alsoEmail, channelNote, connectButton, hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { textDewey } from "./shared/requestAnswers.ts";
import { depositsEnabled, howKnown } from "./shared/deposits.ts";
import { household, runsShelf, shelfNameOf } from "./shared/household.ts";
import { ownRequest } from "./shared/publicShelf.ts";
import { neighborName } from "./shared/nearby.ts";
import { inHand } from "./shared/homeStickers.ts";
import { SHARE_FIRST, mustShareFirst, saidNoBooks } from "./shared/shareFirst.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

// By how well the owner knows them (howKnown in deposits.ts).
const DEPOSIT_LINE = {
  stranger: (t, v) => t("You aren't friends with {borrowerName} on Shelf, so you can ask for a deposit when you approve. Their card is charged only if the book never comes back.", v),
  unsure: (t, v) => t("{borrowerName} joined Shelf through your invite link. If you don't know them, you can ask for a deposit when you approve. Their card is charged only if the book never comes back.", v),
  unknown: (t, v) => t("You said you don't know {borrowerName}, so you can ask for a deposit when you approve. Their card is charged only if the book never comes back.", v),
};

async function sendRequestEmail({ lang, to, ownerName, borrowerName, bookTitle, bookAuthor = '', bookCover = '', appUrl, phone, phoneType, known = 'friend', alerted = false, whatsApp = null, byText = '', until = null, notes = '' }) {
  const { t, subjectLine, formatDate, renderEmail, greeting, bookCard, quote } = emailKit(lang);
  const dashboardUrl = `${appUrl || 'https://shelf.is'}/dashboard?tab=lending`;
  const phoneLine = phone
    ? paragraph(phoneType === 'whatsapp'
        ? t("You can reach them at {phone} (WhatsApp).", { phone: strong(phone) })
        : t("You can reach them at {phone}.", { phone: strong(phone) }))
    : '';
  const html = renderEmail({
    preheader: t("{borrowerName} would like to borrow \"{bookTitle}\". Approve or decline in a tap.", { borrowerName, bookTitle }),
    eyebrow: t("New borrow request"),
    heading: t("{borrowerName} would like to borrow a book", { borrowerName }),
    bodyHtml:
      greeting(ownerName) +
      paragraph(t("{borrowerName} would like to borrow this book from your shelf.", { borrowerName: strong(borrowerName) })) +
      bookCard({
        title: bookTitle, author: bookAuthor, cover: bookCover,
        metaHtml: [until ? t("Requested until: <strong>{date}</strong>", { date: esc(formatDate(until, { month: 'long', day: 'numeric', year: 'numeric' })) }) : ''],
      }) +
      (notes ? quote(notes, borrowerName) : '') +
      phoneLine +
      (DEPOSIT_LINE[known] ? callout(DEPOSIT_LINE[known](t, { borrowerName: strong(borrowerName) })) : '') +
      paragraph(t("Approve or decline the request on your Lending page.")) +
      byText,
    cta: { label: t("Review request"), url: dashboardUrl },
    secondaryCta: whatsApp,
    footerNote: channelNote(t, alerted),
  });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({ from: RESEND_FROM, to, subject: subjectLine(t("{borrowerName} wants to borrow \"{bookTitle}\"", { borrowerName, bookTitle })), html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}

async function sendBorrowerConfirmationEmail({ lang, to, borrowerName, ownerName, bookTitle, bookAuthor = '', bookCover = '', appUrl }) {
  const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(lang);
  const dashboardUrl = `${appUrl || 'https://shelf.is'}/dashboard?tab=browse`;
  const html = renderEmail({
    preheader: t("We've let {ownerName} know. You'll hear back once they respond.", { ownerName: ownerName || t('the owner') }),
    eyebrow: t("Request sent"),
    heading: t("Your request is on its way"),
    bodyHtml:
      greeting(borrowerName) +
      paragraph(t("Your request to borrow this book from {ownerName} has been sent.", { ownerName: strong(ownerName || t('the owner')) })) +
      bookCard({ title: bookTitle, author: bookAuthor, cover: bookCover }) +
      paragraph(t("We'll let you know when they approve or decline it.")),
    cta: { label: t("Browse more books"), url: dashboardUrl },
  });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${RESEND_API_KEY}` },
    body: JSON.stringify({ from: RESEND_FROM, to, subject: subjectLine(t("Your request to borrow \"{bookTitle}\" was sent", { bookTitle })), html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}

// Borrower-initiated flow. Instead of immediately checking the book out, this
// creates a PENDING LendingRequest and notifies the owner so they can approve
// or reject it. The book is NOT checked out until the owner approves.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id, borrower_name, due_date, notes, group_id, sticker_code, no_books } = await req.json();
    const borrower_email = user.email; // people only ever ask for themselves

    if (!book_id) {
      return Response.json({ error: 'Missing required fields: book_id' }, { status: 400 });
    }

    // Requests that come from a group page must come from a member of that group.
    if (group_id && !(await activeMembership(api, group_id, user.email))) {
      return Response.json({ error: 'You are not a member of this group.' }, { status: 403 });
    }

    if (group_id && await goalOf(api.asServiceRole.entities, group_id)) {
      return Response.json({ error: "This group isn't open yet. You can borrow here once enough friends have joined." }, { status: 409 });
    }

    const books = await api.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (book.status !== 'available') {
      return Response.json({ error: 'This book is no longer available to borrow.' }, { status: 409 });
    }

    // Resolve the owner from the book, falling back to the library.
    let ownerEmail = book.owner_email;
    let ownerName = book.owner_name;
    if ((!ownerEmail || !ownerName) && book.library_id) {
      const lib = await api.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
      if (lib) {
        ownerEmail = ownerEmail || lib.owner_email;
        ownerName = ownerName || lib.owner_name;
      }
    }

    if (await runsShelf(api.asServiceRole.entities, user, ownerEmail)) {
      return Response.json({ error: 'This book is already on your shelf.' }, { status: 409 });
    }
    // A shared shelf: both of them hear about it, and either can answer.
    const owners = ownerEmail ? await household(api.asServiceRole.entities, ownerEmail) : [];
    const shared = owners.length > 1;
    if (shared) ownerName = await shelfNameOf(api.asServiceRole.entities, ownerEmail) || ownerName;

    // From a reader nearby: until the owner says yes, whoever asks knows only their initials.
    const neighbor = group_id || sticker_code ? null : await neighborName(api.asServiceRole.entities, user, ownerEmail);
    const shownOwner = neighbor || ownerName;

    const borrowerName = personName(borrower_name || user.full_name, borrower_email);
    const todayStr = new Date().toISOString().split('T')[0];

    // Avoid duplicate pending requests from the same borrower for the same book.
    const existing = await api.asServiceRole.entities.LendingRequest.filter({
      book_id,
      requester_email: borrower_email,
      status: 'pending',
    });
    if (existing.length > 0) {
      return Response.json({ error: 'You already have a pending request for this book.' }, { status: 409 });
    }

    // Each request writes to the owner, so asking and cancelling over and over has a limit.
    const cancelled = await api.asServiceRole.entities.LendingRequest.filter({ book_id, requester_email: borrower_email, status: 'cancelled', requested_date: todayStr });
    if (cancelled.length >= 3) {
      return Response.json({ error: 'You asked for this book several times today. Please try again tomorrow.' }, { status: 429 });
    }

    // Their second book from people who aren't friends, and nothing on their shelf: they share first, or say they have none
    // (no_books). Not for someone holding the book already, who scanned its sticker.
    const in_hand = await inHand(api.asServiceRole.entities, sticker_code, book);
    if (!in_hand && await mustShareFirst(api.asServiceRole.entities, user, ownerEmail)) {
      if (no_books !== true) {
        if (!user.asked_to_share) await api.asServiceRole.entities.User.update(user.id, { asked_to_share: new Date().toISOString() });
        return Response.json({ error: "Before your next book from someone who isn't your friend on Shelf, add a few of your own that you'd lend. If you have none, say so on shelf.is or tell Dewey, and you can borrow anyway.", code: SHARE_FIRST }, { status: 409 });
      }
      await saidNoBooks(api.asServiceRole.entities, user);
    }

    const request = await api.asServiceRole.entities.LendingRequest.create({
      book_id,
      book_title: book.title,
      library_id: book.library_id,
      requester_email: borrower_email,
      requester_name: borrower_name || user.full_name || publicEmail(borrower_email),
      requester_phone: user.phone_number || null,
      requester_phone_type: user.phone_type || null,
      owner_email: ownerEmail,
      owner_name: shownOwner,
      ...(neighbor && { nearby: true }),
      status: 'pending',
      requested_date: todayStr,
      due_date: due_date || null,
      notes: notes || null,
      // They scanned the sticker inside the book, so a yes marks it as lent (respondLendingRequest).
      ...(in_hand && { in_hand: true }),
    });

    // Notify the owner that someone REQUESTED to borrow (not that it was lent).
    for (const ownerEmail of owners) {
      await api.asServiceRole.entities.Notification.create({
        recipient_email: ownerEmail,
        type: 'borrow_requested',
        title: 'New borrow request',
        message: `${borrowerName} requested to borrow "${book.title}". Approve or decline it on your Lending page.`,
        book_id,
        book_title: book.title,
        read: false,
      });

      // Someone who isn't a friend: the owner can also ask for a deposit. When a friend only came through
      // their link, Dewey asks once they tap Approve (server/agent/know.js).
      const known = depositsEnabled() ? await howKnown(api.asServiceRole.entities, ownerEmail, borrower_email) : 'friend';
      const alerted = await sendAlert(api, ownerEmail, known === 'stranger' ? 'borrow_request_deposit' : 'borrow_request', [borrowerName, book.title, request.id], { key: `borrow_request:${request.id}${ownerEmail === owners[0] ? '' : ':partner'}` });

      // Also email the owner so they don't have to be in the app to see it.
      const ownerLang = await emailLang(api, ownerEmail);
      if (await alsoEmail(api, ownerEmail, alerted)) await sendRequestEmail({
        lang: ownerLang,
        to: ownerEmail,
        ownerName: shared ? (await api.asServiceRole.entities.User.filter({ email: ownerEmail }, null, 1))[0]?.full_name : ownerName,
        borrowerName,
        bookTitle: book.title,
        bookAuthor: book.author,
        bookCover: book.cover_image,
        appUrl: Deno.env.get("APP_URL"),
        phone: user.phone_number,
        phoneType: user.phone_type,
        known,
        until: due_date,
        notes,
        alerted,
        byText: await textDewey(api, ownerEmail, emailKit(ownerLang).t, borrowerName),
        whatsApp: await connectButton(api, ownerEmail, emailKit(ownerLang).t, '/dashboard?tab=lending'),
      }).catch((e) => console.error('Failed to send borrow request email', e?.message));
    }

    // Confirmation email to the borrower so they know the request went through.
    if (hasInbox(borrower_email)) {
      await sendBorrowerConfirmationEmail({
        lang: await emailLang(api, borrower_email, user.email),
        to: borrower_email,
        borrowerName,
        ownerName: shownOwner,
        bookTitle: book.title,
        bookAuthor: book.author,
        bookCover: book.cover_image,
        appUrl: Deno.env.get("APP_URL"),
      }).catch((e) => console.error('Failed to send borrower confirmation email', e?.message));
    }

    return Response.json({ request: ownRequest(request) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});