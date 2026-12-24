// Generated from functions/notifyLoanEvent.ts by scripts/port-functions.mjs. Do not edit by hand.
import { createClientFromRequest } from "../client.js";
import { personName } from "../shared/groups.js";
var stdin_default = (async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const { event, book_id, book_title, borrower_name, borrower_email, owner_email, owner_name, due_date } = await req.json();
    if (!event || !book_id) {
      return Response.json({ error: "Missing required fields: event and book_id" }, { status: 400 });
    }
    const dueText = due_date ? ` Due ${new Date(due_date).toLocaleDateString()}.` : "";
    const borrowerLabel = personName(borrower_name, borrower_email) || "someone";
    const ownerLabel = owner_name || "a friend";
    const notifications = [];
    if (event === "lent") {
      if (borrower_email) {
        notifications.push({
          recipient_email: borrower_email,
          type: "book_borrowed",
          title: "You borrowed a book",
          message: `You borrowed "${book_title}" from ${ownerLabel}.${dueText}`,
          book_id,
          book_title,
          read: false
        });
      }
      if (owner_email) {
        notifications.push({
          recipient_email: owner_email,
          type: "book_lent",
          title: "Your book was lent out",
          message: `You lent "${book_title}" to ${borrowerLabel}.${dueText}`,
          book_id,
          book_title,
          read: false
        });
      }
    } else if (event === "returned") {
      if (borrower_email) {
        notifications.push({
          recipient_email: borrower_email,
          type: "book_returned_borrower",
          title: "Book returned",
          message: `You returned "${book_title}" to ${ownerLabel}.`,
          book_id,
          book_title,
          read: false
        });
      }
      if (owner_email) {
        notifications.push({
          recipient_email: owner_email,
          type: "book_returned_lender",
          title: "Your book was returned",
          message: `${borrowerLabel} returned "${book_title}".`,
          book_id,
          book_title,
          borrower_email,
          borrower_name: borrowerLabel,
          read: false
        });
      }
    }
    if (notifications.length > 0) {
      await api.asServiceRole.entities.Notification.bulkCreate(notifications);
    }
    return Response.json({ created: notifications.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
export {
  stdin_default as default
};
