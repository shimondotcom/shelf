import { useState, useEffect } from "react";
import { Clock, Mail, CheckCircle, AlertCircle, Bell, MoreVertical, Calendar, CalendarPlus, Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { format, differenceInDays, isPast, addDays } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import ExtendLoanModal from "@/components/ExtendLoanModal";

export default function LentBooksList({ books, onUpdated }) {
  const confirm = useConfirm();
  const [requestingExtension, setRequestingExtension] = useState(null);
  const [extensionDays, setExtensionDays] = useState(7);
  const [extensionReason, setExtensionReason] = useState("");
  const [sending, setSending] = useState(false);
  const [returningId, setReturningId] = useState(null);
  const [remindingId, setRemindingId] = useState(null);
  const [extendingBook, setExtendingBook] = useState(null);
  // Map of book_id -> array of waitlist entries ({ name, email }) not yet notified.
  const [waitlists, setWaitlists] = useState({});

  // Load who's waiting on each lent-out book so owners can factor it into
  // extension decisions.
  useEffect(() => {
    const bookIds = books.map((b) => b.id);
    if (bookIds.length === 0) {
      setWaitlists({});
      return;
    }
    (async () => {
      try {
        const entries = await base44.entities.Waitlist.filter({ book_id: { $in: bookIds }, notified: false });
        const grouped = {};
        for (const e of entries) {
          (grouped[e.book_id] ||= []).push(e);
        }
        setWaitlists(grouped);
      } catch (err) {
        console.error("Failed to load waitlists:", err);
      }
    })();
  }, [books]);

  // Mark a lent book as returned — mirrors CheckoutModal's return flow so the
  // status change, lending history and notifications all fire reliably.
  const handleMarkReturned = async (book) => {
    const ok = await confirm({
      title: "Mark as returned?",
      description: `Confirm that "${book.title}" has been returned by ${book.borrower_name || "the borrower"}.`,
      confirmText: "Mark Returned",
      destructive: false,
    });
    if (!ok) return;
    setReturningId(book.id);
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const updated = await base44.entities.Book.update(book.id, {
        status: "available",
        borrower_name: null,
        borrower_email: null,
        due_date: null,
        checked_out_date: null,
        status_updated_at: new Date().toISOString(),
      });

      const historyRecords = await base44.entities.LendingHistory.filter({ book_id: book.id, status: "out" });
      if (historyRecords[0]) {
        const h = historyRecords[0];
        const daysOverdue = book.due_date && todayStr > book.due_date
          ? Math.floor((new Date(todayStr) - new Date(book.due_date)) / (1000 * 60 * 60 * 24))
          : 0;
        await base44.entities.LendingHistory.update(h.id, {
          returned_date: todayStr,
          days_overdue: daysOverdue,
          status: daysOverdue > 0 ? "returned_late" : "returned_on_time",
        });
      }

      await base44.functions.invoke("notifyLoanEvent", {
        event: "returned",
        book_id: book.id,
        book_title: book.title,
        borrower_name: book.borrower_name,
        borrower_email: book.borrower_email,
        owner_email: book.owner_email,
        owner_name: book.owner_name,
      }).catch(() => {});

      onUpdated?.(updated);
    } catch (err) {
      console.error("Failed to mark returned:", err);
    } finally {
      setReturningId(null);
    }
  };

  // Send an immediate reminder email nudging the borrower about the due date.
  const handleSendReminder = async (book) => {
    if (!book.borrower_email) return;
    setRemindingId(book.id);
    try {
      const dueText = book.due_date
        ? `It's due back on ${format(new Date(book.due_date), "MMMM d, yyyy")}.`
        : "";
      await base44.integrations.Core.SendEmail({
        from_name: book.owner_name || "Shelf",
        to: book.borrower_email,
        subject: `Reminder: "${book.title}"`,
        body: `Hi ${book.borrower_name || "there"},\n\nJust a friendly reminder about "${book.title}" that you borrowed. ${dueText}\n\nThanks!`,
      });
    } catch (err) {
      console.error("Failed to send reminder:", err);
    } finally {
      setRemindingId(null);
    }
  };

  const handleRequestExtension = async (book) => {
    setSending(true);
    try {
      const newDueDate = new Date();
      newDueDate.setDate(newDueDate.getDate() + extensionDays);
      
      await base44.functions.invoke("handleExtensionRequest", {
        action: "request",
        book_id: book.id,
        book_title: book.title,
        library_id: book.library_id,
        requested_due_date: newDueDate.toISOString().split("T")[0],
        reason: extensionReason,
      });
      setRequestingExtension(null);
      setExtensionDays(7);
      setExtensionReason("");
    } catch (err) {
      console.error("Failed to request extension:", err);
    } finally {
      setSending(false);
    }
  };

  const getStatusColor = (dueDate) => {
    const daysLeft = differenceInDays(new Date(dueDate), new Date());
    if (daysLeft < 0) return "text-red-600 bg-red-50 border-red-200";
    if (daysLeft <= 3) return "text-amber-600 bg-amber-50 border-amber-200";
    return "text-green-600 bg-green-50 border-green-200";
  };

  const getStatusText = (dueDate) => {
    const daysLeft = differenceInDays(new Date(dueDate), new Date());
    if (daysLeft < 0) return `${Math.abs(daysLeft)} days overdue`;
    if (daysLeft === 0) return "Due today";
    if (daysLeft === 1) return "1 day left";
    return `${daysLeft} days left`;
  };

  if (books.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed border-border rounded-xl">
        <p className="text-muted-foreground text-sm">No books currently lent out</p>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {/* Table Header */}
      <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-muted/50 rounded-t-xl text-xs font-medium text-muted-foreground border-b border-border">
        <div className="col-span-4">Book</div>
        <div className="col-span-3">Borrower</div>
        <div className="col-span-2">Due Date</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-1"></div>
      </div>

      {/* Table Rows */}
      {books.map((book) => {
        const statusClass = getStatusColor(book.due_date);
        const statusText = getStatusText(book.due_date);
        const isOverdue = isPast(new Date(book.due_date));

        return (
          <div key={book.id} className="grid grid-cols-12 gap-4 px-4 py-4 bg-card border-b border-border last:border-0 hover:bg-accent/30 transition-colors items-center">
            {/* Book */}
            <div className="col-span-4 flex items-center gap-3">
              {book.cover_image ? (
                <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
              ) : (
                <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
              )}
              <div className="min-w-0">
                <p className="font-medium text-sm leading-snug truncate">{book.title}</p>
                {book.author && <p className="text-xs text-muted-foreground truncate">{book.author}</p>}
                {(waitlists[book.id]?.length > 0) && (
                  <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">
                    <Users className="w-3 h-3" />
                    {waitlists[book.id].length} waiting
                  </span>
                )}
              </div>
            </div>

            {/* Borrower */}
            <div className="col-span-3">
              <p className="text-sm font-medium">{book.borrower_name || "Unknown"}</p>
              <p className="text-xs text-muted-foreground truncate">{book.borrower_email}</p>
            </div>

            {/* Due Date */}
            <div className="col-span-2">
              <div className="flex items-center gap-1.5 text-sm">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                <span>{format(new Date(book.due_date), "MMM d, yyyy")}</span>
              </div>
            </div>

            {/* Status */}
            <div className="col-span-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${statusClass}`}>
                <Clock className="w-3 h-3" />
                {statusText}
              </span>
            </div>

            {/* Actions */}
            <div className="col-span-1 flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="w-8 h-8">
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem
                    onClick={() => handleMarkReturned(book)}
                    disabled={returningId === book.id}
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    {returningId === book.id ? "Returning..." : "Mark Returned"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      window.location.href = `mailto:${book.borrower_email}?subject=About "${book.title}"&body=Hi ${book.borrower_name || 'there'},\n\nI hope you're enjoying the book!\n\nBest regards`;
                    }}
                  >
                    <Mail className="w-4 h-4 mr-2" />
                    Message Borrower
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleSendReminder(book)}
                    disabled={remindingId === book.id || !book.borrower_email}
                  >
                    <Bell className="w-4 h-4 mr-2" />
                    {remindingId === book.id ? "Sending..." : "Send Reminder"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setExtendingBook(book)}>
                    <CalendarPlus className="w-4 h-4 mr-2" />
                    Extend Lending Period
                  </DropdownMenuItem>
                  {isOverdue && (
                    <DropdownMenuItem
                      onClick={() => setRequestingExtension(book.id)}
                      className="text-amber-600"
                    >
                      <AlertCircle className="w-4 h-4 mr-2" />
                      Request Extension
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        );
      })}

      {/* Lender-initiated loan extension */}
      {extendingBook && (
        <ExtendLoanModal
          book={extendingBook}
          onClose={() => setExtendingBook(null)}
          onUpdated={(updated) => onUpdated?.(updated)}
        />
      )}

      {/* Extension Request Modal */}
      {requestingExtension && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl p-6">
            <h3 className="font-medium text-lg mb-4">Request Extension</h3>
            <p className="text-sm text-muted-foreground mb-4">
              How many extra days do you need?
            </p>

            {(waitlists[requestingExtension]?.length > 0) && (
              <div className="flex items-start gap-2 mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  <strong>{waitlists[requestingExtension].length} {waitlists[requestingExtension].length === 1 ? "person is" : "people are"} waiting</strong> for this book. Extending the loan will keep them waiting longer — you may want to decline.
                </span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Extra Days</label>
                <div className="flex gap-2">
                  {[7, 14, 21, 30].map((days) => (
                    <button
                      key={days}
                      onClick={() => setExtensionDays(days)}
                      className={`flex-1 py-2 text-sm rounded-lg border ${
                        extensionDays === days
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background border-border hover:bg-accent"
                      }`}
                    >
                      +{days}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Reason (optional)</label>
                <textarea
                  value={extensionReason}
                  onChange={(e) => setExtensionReason(e.target.value)}
                  placeholder="Briefly explain why you need more time..."
                  className="w-full p-3 text-sm border border-border rounded-lg resize-none"
                  rows={3}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRequestingExtension(null);
                    setExtensionDays(7);
                    setExtensionReason("");
                  }}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleRequestExtension(books.find(b => b.id === requestingExtension))}
                  disabled={sending}
                  className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {sending ? "Sending..." : "Send Request"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}