// Generated from functions/lendBook.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { normEmail, personName, publicEmail } from "../shared/groups.js";
import { lendAs, runsBook } from "../shared/household.js";
import { requestFriend } from "../shared/friends.js";
import { fullNumber, loanInvite, newGuestEmail, newLoanCode } from "../shared/loanLinks.js";
import { userLang } from "../shared/emailLanguage.js";
import { deweyEnabled } from "../shared/whatsapp.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { book_id, borrower_name, borrower_phone, due_date, ...body } = await req.json();
    const byPhone = !body.borrower_email && !!borrower_phone;
    let phone = null;
    if (byPhone) {
      if (!deweyEnabled()) return Response.json({ error: "WhatsApp is not available for this account." }, { status: 400 });
      const mine = (await api.asServiceRole.entities.WhatsappLink.filter({ user_id: user.id })).map((l) => l.phone);
      phone = fullNumber(borrower_phone, mine[0] || user.phone_number);
      if (!phone) return Response.json({ error: "That number doesn't look right. Start it with + and the country code." }, { status: 400 });
      if (mine.includes(phone)) return Response.json({ error: "That's your own number." }, { status: 400 });
    }
    const borrower_email = byPhone ? newGuestEmail() : body.borrower_email;
    if (!book_id || !borrower_email) {
      return Response.json({ error: "Missing required fields: book_id and borrower_email" }, { status: 400 });
    }
    const books = await api.asServiceRole.entities.Book.filter({ id: book_id });
    const book = books[0];
    if (!book) return Response.json({ error: "Book not found" }, { status: 404 });
    let ownerEmail = book.owner_email;
    let ownerName = book.owner_name;
    let lib = null;
    if (book.library_id) {
      lib = await api.asServiceRole.entities.Library.get(book.library_id).catch(() => null);
    }
    if (!ownerEmail && lib) {
      ownerEmail = lib.owner_email;
      ownerName = lib.owner_name;
    }
    if (!await runsBook(api.asServiceRole.entities, user, book, ownerEmail) && user.role !== "admin") {
      return Response.json({ error: "Only the book owner can lend this book." }, { status: 403 });
    }
    if (book.status === "checked_out") {
      return Response.json({ error: "This book is already checked out." }, { status: 409 });
    }
    const borrowerTrimmed = borrower_email.trim();
    const borrowerLower = borrowerTrimmed.toLowerCase();
    let isGuestLoan = byPhone;
    let invite = null;
    if (!byPhone) try {
      const [exactMatch, lowerMatch] = await Promise.all([
        api.asServiceRole.entities.User.filter({ email: borrowerTrimmed }),
        borrowerTrimmed !== borrowerLower ? api.asServiceRole.entities.User.filter({ email: borrowerLower }) : Promise.resolve([])
      ]);
      isGuestLoan = exactMatch.length === 0 && lowerMatch.length === 0;
    } catch (e) {
      isGuestLoan = false;
    }
    const todayStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const borrowerName = personName(borrower_name, borrower_email);
    if (!ownerName && normEmail(ownerEmail) === normEmail(user.email)) ownerName = user.full_name;
    const loan = await lendAs(api.asServiceRole.entities, user, book, { email: ownerEmail, name: ownerName });
    [ownerEmail, ownerName] = [loan.email, loan.name];
    const updated = await api.asServiceRole.entities.Book.update(book_id, {
      status: "checked_out",
      ...loan.on_book,
      borrower_name: borrower_name || publicEmail(borrower_email),
      borrower_email,
      due_date: due_date || null,
      checked_out_date: todayStr,
      status_updated_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    const activeHistory = await api.asServiceRole.entities.LendingHistory.filter({ book_id, status: "out" });
    if (activeHistory.length === 0) {
      await api.asServiceRole.entities.LendingHistory.create({
        book_id,
        book_title: book.title,
        library_id: loan.library_id,
        borrower_name: borrower_name || publicEmail(borrower_email),
        borrower_email,
        checked_out_date: todayStr,
        due_date: due_date || null,
        status: "out"
      });
    }
    const dueText = due_date ? ` Due ${new Date(due_date).toLocaleDateString()}.` : "";
    const notifications = [
      !byPhone && {
        recipient_email: borrower_email,
        type: "book_borrowed",
        title: "You borrowed a book",
        message: `You borrowed "${book.title}" from ${ownerName || "a friend"}.${dueText}`,
        book_id,
        book_title: book.title,
        read: false
      }
    ].filter(Boolean);
    if (ownerEmail) {
      notifications.push({
        recipient_email: ownerEmail,
        type: "book_lent",
        title: "Your book was lent out",
        message: `You lent "${book.title}" to ${borrowerName}.${dueText}`,
        book_id,
        book_title: book.title,
        read: false
      });
    }
    await api.asServiceRole.entities.Notification.bulkCreate(notifications);
    if (isGuestLoan) {
      const confirmToken = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
      try {
        const loanRow = await api.asServiceRole.entities.GuestLoan.create({
          book_id,
          book_title: book.title,
          book_author: book.author || null,
          library_id: loan.library_id,
          owner_email: ownerEmail,
          owner_name: ownerName,
          guest_name: byPhone ? borrower_name || "" : borrowerName,
          guest_email: borrowerTrimmed,
          due_date: due_date || null,
          status: "invited",
          claim_code: newLoanCode(),
          ...byPhone && { guest_phone: phone },
          confirm_token: confirmToken,
          invited_at: (/* @__PURE__ */ new Date()).toISOString()
        });
        if (byPhone) invite = loanInvite(loanRow, user.agent_state?.lang || userLang(user));
        else await api.functions.invoke("sendGuestLoanInvite", {
          book_title: book.title,
          book_author: book.author || null,
          guest_name: borrowerName,
          guest_email: borrowerTrimmed,
          lender_name: ownerName || "your friend",
          due_date: due_date || null,
          token: confirmToken
        }).catch((e) => console.error("sendGuestLoanInvite failed", e?.message));
      } catch (e) {
        console.error("Guest loan setup failed", e?.message);
      }
    }
    await api.functions.invoke("sendLoanConfirmations", {
      book_title: book.title,
      book_id: book.id,
      borrower_name: borrower_name || publicEmail(borrower_email),
      borrower_email: borrowerTrimmed,
      lender_name: ownerName || "your friend",
      lender_email: ownerEmail,
      library_id: loan.library_id,
      due_date: due_date || null,
      guest: isGuestLoan
    }).catch((e) => console.error("sendLoanConfirmations failed", e?.message));
    if (!byPhone && ownerEmail && ownerEmail.toLowerCase() !== borrowerLower) {
      await requestFriend(api, { email: ownerEmail, full_name: ownerName || "" }, { email: borrowerTrimmed, full_name: borrower_name || "" }, { asked_by_email: true }).catch((e) => console.error("friend request failed", e?.message));
    }
    return Response.json({ book: updated, is_guest_loan: isGuestLoan, ...invite && { invite } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
