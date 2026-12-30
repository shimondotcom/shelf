import { createClientFromRequest } from '../server/client.js';
import { depositsEnabled, openDepositForBook, releaseForBook, reportReturned } from "./shared/deposits.ts";
import { canReportDamage } from "./shared/damage.ts";
import { appendUnsubscribeLink } from "./shared/emailUnsubscribe.ts";
import { paragraph } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { alsoEmail, channelNote, sendAlert } from "./shared/whatsappAlerts.ts";
import { personName } from "./shared/groups.ts";
import { lenderOf, runsBook } from "./shared/household.ts";
import { borrowedBook } from "./shared/publicShelf.ts";

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { book_id } = await req.json();
    if (!book_id) {
      return Response.json({ error: 'Missing required field: book_id' }, { status: 400 });
    }

    // Borrowers have no RLS update access to the book, so use service role.
    const books = await api.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    // Only the current borrower (or the owner, or whoever shares their shelf) may mark it returned.
    const isOwner = await runsBook(api.asServiceRole.entities, user, book);
    const lenderEmail = lenderOf(book);
    if (book.borrower_email !== user.email && !isOwner && user.role !== 'admin') {
      return Response.json({ error: 'You are not the borrower of this book.' }, { status: 403 });
    }
    if (book.status !== 'checked_out') {
      return Response.json({ error: 'This book is not currently checked out.' }, { status: 409 });
    }

    let released = null; // its deposit, when damage can still be reported
    // With a deposit at stake the borrower's word isn't enough: the owner confirms, and
    // the loan stays open until then.
    if (depositsEnabled()) {
      const deposit = await openDepositForBook(api.asServiceRole.entities, book);
      if (deposit && !isOwner && user.role !== 'admin') {
        if (['active', 'claimed'].includes(deposit.status)) await reportReturned(api, deposit);
        return Response.json({ book: borrowedBook(book, user), awaiting_owner: true });
      }
      released = (await releaseForBook(api.asServiceRole.entities, book_id)).find((d) => canReportDamage(d)) || null;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const borrowerName = personName(book.borrower_name, book.borrower_email) || 'A borrower';

    // Take the waitlist before the book becomes available: that change also runs notifyWaitlist
    // (server/extra/entityHook.js), and nobody should hear about the same book twice.
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    const { Waitlist } = api.asServiceRole.entities;
    const waitlist = RESEND_API_KEY ? await Waitlist.filter({ book_id, notified: false }).catch(() => []) : [];
    const markNotified = (entry, notified) => Waitlist.update(entry.id, { notified }).catch((e) => console.error('waitlist', entry.id, e.message));
    await Promise.all(waitlist.map((entry) => markNotified(entry, true)));

    const updated = await api.asServiceRole.entities.Book.update(book_id, {
      status: 'available',
      borrower_name: null,
      borrower_email: null,
      due_date: null,
      checked_out_date: null,
      status_updated_at: new Date().toISOString(),
    }).catch(async (e) => {
      await Promise.all(waitlist.map((entry) => markNotified(entry, false)));
      throw e;
    });

    // Close out the open lending history record with the return date.
    const historyRecords = await api.asServiceRole.entities.LendingHistory.filter({ book_id, status: 'out' });
    if (historyRecords[0]) {
      const h = historyRecords[0];
      const daysOverdue = book.due_date && todayStr > book.due_date
        ? Math.floor((new Date(todayStr).getTime() - new Date(book.due_date).getTime()) / (1000 * 60 * 60 * 24))
        : 0;
      await api.asServiceRole.entities.LendingHistory.update(h.id, {
        returned_date: todayStr,
        days_overdue: daysOverdue,
        status: daysOverdue > 0 ? 'returned_late' : 'returned_on_time',
      });
    }

    // Close out any guest-loan record for this book.
    const guestLoans = await api.asServiceRole.entities.GuestLoan.filter({
      book_id,
      status: { $in: ['invited', 'handed_over'] },
    });
    if (guestLoans.length) {
      await api.asServiceRole.entities.GuestLoan.bulkUpdate(
        guestLoans.map((g) => ({ id: g.id, status: 'returned', returned_at: todayStr }))
      );
    }

    // Notify both parties (in-app).
    const notifications = [
      {
        recipient_email: book.borrower_email,
        type: 'book_returned_borrower',
        title: 'You returned a book',
        message: `You returned "${book.title}" to ${book.owner_name || 'its owner'}.`,
        book_id,
        book_title: book.title,
        read: false,
      },
    ];
    if (lenderEmail) {
      notifications.push({
        recipient_email: lenderEmail,
        type: 'book_returned_lender',
        title: 'Your book was returned',
        message: `${borrowerName} returned "${book.title}" to you.${released ? ' If it came back badly damaged, you have a week to report it.' : ''}`,
        ...(released && { deposit_id: released.id }),
        book_id,
        book_title: book.title,
        borrower_email: book.borrower_email,
        borrower_name: borrowerName,
        read: false,
      });
    }
    await api.asServiceRole.entities.Notification.bulkCreate(notifications.filter(n => n.recipient_email));

    // Notify anyone on the waitlist that this book is now available again.
    let waitlistNotified = 0;
    try {
      const bookUrl = `${Deno.env.get('APP_URL') || 'https://shelf.is'}/book/${book_id}`;
      if (waitlist.length) {
        await Promise.all(waitlist.map(async (entry) => {
          try {
            const alerted = await sendAlert(api, entry.email, 'book_back', [book.title, bookUrl], { key: `book_back:${entry.id}` });
            if (!(await alsoEmail(api, entry.email, alerted))) {
              waitlistNotified++;
              return;
            }
            const { t, subjectLine, renderEmail, greeting, bookCard } = emailKit(await emailLang(api, entry.email, book.owner_email));
            const waitlistHtml = appendUnsubscribeLink(
              renderEmail({
                preheader: t("\"{title}\" was just returned and is available to borrow again.", { title: book.title }),
                eyebrow: t("Waitlist"),
                heading: t("Back on the shelf"),
                bodyHtml:
                  greeting(entry.name) +
                  paragraph(t("Good news: a book you were waiting for has just been returned and is available to borrow again.")) +
                  bookCard({ title: book.title, author: book.author, cover: book.cover_image, url: bookUrl }) +
                  paragraph(t("Head to Shelf to request it before someone else does!")),
                cta: { label: t("Request this book"), url: bookUrl },
                footerNote: channelNote(t, alerted),
              }),
              entry.email
            );
            const res = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${RESEND_API_KEY}`,
              },
              body: JSON.stringify({
                from: 'Shelf <hello@shelf.is>',
                to: entry.email,
                subject: subjectLine(t("\"{title}\" is available again on Shelf!", { title: book.title })),
                html: waitlistHtml,
              }),
            });
            if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
            waitlistNotified++;
          } catch (e) {
            await markNotified(entry, false);
            console.error('Failed to notify waitlist entry', entry.id, e.message);
          }
        }));
      }
    } catch (e) {
      console.error('Waitlist notification step failed:', e.message);
    }

    return Response.json({ book: borrowedBook(updated, user), waitlistNotified, ...(released && isOwner && { damage_deposit_id: released.id }) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});