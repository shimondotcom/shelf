import { useState, useEffect } from "react";
import { Clock, Mail, CheckCircle, Bell, MoreVertical, Calendar, CalendarPlus, Users, BookOpen } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { parseDueDate, getDueStatusColor, getDueStatusText } from "@/lib/loanDates";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import ExtendLoanModal from "@/components/ExtendLoanModal";
import GuestLoanStatus from "@/components/GuestLoanStatus";

export default function LentBooksList({ books, onUpdated }) {
  const confirm = useConfirm();
  const [returningId, setReturningId] = useState(null);
  const [remindingId, setRemindingId] = useState(null);
  const [extendingBook, setExtendingBook] = useState(null);
  const [handingOverId, setHandingOverId] = useState(null);
  // book_id -> guest-loan record, for books lent to someone not on Shelf yet.
  const [guestLoans, setGuestLoans] = useState({});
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

  // Load the guest-loan state (receipt confirmation + handoff) for these books.
  useEffect(() => {
    const bookIds = books.map((b) => b.id);
    if (bookIds.length === 0) {
      setGuestLoans({});
      return;
    }
    (async () => {
      try {
        const loans = await base44.entities.GuestLoan.filter({ book_id: { $in: bookIds } });
        const grouped = {};
        for (const l of loans) {
          if (l.status === "returned" || l.status === "cancelled") continue;
          grouped[l.book_id] = l;
        }
        setGuestLoans(grouped);
      } catch (err) {
        console.error("Failed to load guest loans:", err);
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

  // Lender records that the physical handoff happened (the borrower may or may
  // not have confirmed receipt from their own email).
  const handleMarkHandedOver = async (book) => {
    const loan = guestLoans[book.id];
    if (!loan) return;
    setHandingOverId(book.id);
    try {
      const res = await base44.functions.invoke("markGuestLoanHandedOver", { guest_loan_id: loan.id });
      const updated = res?.data?.loan;
      if (updated) setGuestLoans((prev) => ({ ...prev, [book.id]: updated }));
    } catch (err) {
      console.error("Failed to record handover:", err);
    } finally {
      setHandingOverId(null);
    }
  };

  if (books.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed border-border rounded-xl">
        <p className="text-muted-foreground text-sm">No books currently lent out</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden">
      {/* Table Header */}
      <div className="hidden md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7.25rem_9.5rem_2rem] gap-4 px-4 py-3 bg-muted/50 rounded-t-xl text-xs font-medium text-muted-foreground border-b border-border">
        <div>Book</div>
        <div>Borrower</div>
        <div>Due Date</div>
        <div>Status</div>
        <div />
      </div>

      {/* Table Rows */}
      {books.map((book) => {
        const statusClass = getDueStatusColor(book.due_date);
        const statusText = getDueStatusText(book.due_date);
        return (
          <div key={book.id} className="grid grid-cols-[minmax(0,1fr)_2rem] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7.25rem_9.5rem_2rem] gap-x-3 gap-y-2 md:gap-4 px-4 py-4 bg-card border-b border-border last:border-0 hover:bg-accent/30 transition-colors items-center">
            {/* Book */}
            <div className="col-start-1 row-start-1 md:col-start-auto md:row-start-auto flex items-center gap-3">
              {book.cover_image ? (
                <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
              ) : (
                <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
              )}
              <div className="min-w-0">
                <p className="font-medium text-sm leading-snug line-clamp-2">{book.title}</p>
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
            <div className="col-span-2 row-start-2 pl-[52px] flex flex-wrap items-center gap-x-4 gap-y-1.5 md:contents">
              <div className="min-w-0 basis-full sm:basis-auto sm:mr-2 md:mr-0">
                <p className="text-sm font-medium truncate">{book.borrower_name || "Unknown"}</p>
                <p className="text-xs text-muted-foreground truncate">{book.borrower_email}</p>
                <GuestLoanStatus loan={guestLoans[book.id]} />
              </div>

              {/* Due Date */}
              <div className="whitespace-nowrap">
                <div className="flex items-center gap-1.5 text-sm">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{format(parseDueDate(book.due_date), "MMM d, yyyy")}</span>
                </div>
              </div>

              {/* Status */}
              <div className="whitespace-nowrap">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${statusClass}`}>
                  <Clock className="w-3 h-3" />
                  {statusText}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="col-start-2 row-start-1 md:col-start-auto md:row-start-auto flex justify-end self-start md:self-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="w-8 h-8">
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {guestLoans[book.id] && guestLoans[book.id].status !== "handed_over" && (
                    <DropdownMenuItem
                      onClick={() => handleMarkHandedOver(book)}
                      disabled={handingOverId === book.id}
                    >
                      <BookOpen className="w-4 h-4 mr-2" />
                      {handingOverId === book.id ? "Saving..." : "Mark Handed Over"}
                    </DropdownMenuItem>
                  )}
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

    </div>
  );
}