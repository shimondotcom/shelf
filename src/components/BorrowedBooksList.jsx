import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Calendar, Clock, Check, CalendarClock, MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format, differenceInDays } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ExtensionRequestModal from "./ExtensionRequestModal.jsx";
import { useConfirm } from "@/components/ConfirmDialogProvider";

export default function BorrowedBooksList() {
  const confirm = useConfirm();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState(null);
  const [extensionBook, setExtensionBook] = useState(null);
  const [requestedIds, setRequestedIds] = useState([]);

  useEffect(() => {
    load();
  }, []);

  const handleReturn = async (book) => {
    const ok = await confirm({
      title: "Mark as returned?",
      description: `Confirm that you've returned "${book.title}" to its owner.`,
      confirmText: "Mark Returned",
      destructive: false,
    });
    if (!ok) return;
    setReturningId(book.id);
    try {
      await base44.functions.invoke("returnBook", { book_id: book.id });
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
    } catch (e) {
      alert(e?.response?.data?.error || "Couldn't mark this book as returned. Please try again.");
    } finally {
      setReturningId(null);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("getBorrowedBooks", {});
      setBooks(res?.data?.books || []);
    } catch (e) {
      console.error("Failed to load borrowed books", e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (books.length === 0) {
    return (
      <div className="text-center py-16 border border-dashed border-border rounded-2xl">
        <div className="text-4xl mb-3">📚</div>
        <h3 className="font-fraunces text-lg mb-1">No borrowed books</h3>
        <p className="text-muted-foreground text-sm max-w-sm mx-auto">
          Books you borrow from friends' shelves will appear here.
        </p>
      </div>
    );
  }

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

  return (
    <div className="space-y-0">
      {/* Table Header */}
      <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-muted/50 rounded-t-xl text-xs font-medium text-muted-foreground border-b border-border">
        <div className="col-span-4">Book</div>
        <div className="col-span-3">From</div>
        <div className="col-span-2">Due Date</div>
        <div className="col-span-2">Status</div>
        <div className="col-span-1"></div>
      </div>

      {/* Table Rows */}
      {books.map((book) => (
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
            </div>
          </div>

          {/* From (owner) */}
          <div className="col-span-3">
            <p className="text-sm font-medium">{book.owner_name || "Unknown"}</p>
            {book.library_name && <p className="text-xs text-muted-foreground truncate">{book.library_name}</p>}
          </div>

          {/* Due Date */}
          <div className="col-span-2">
            {book.due_date ? (
              <div className="flex items-center gap-1.5 text-sm">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                <span>{format(new Date(book.due_date), "MMM d, yyyy")}</span>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">—</span>
            )}
          </div>

          {/* Status */}
          <div className="col-span-2">
            {book.due_date ? (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${getStatusColor(book.due_date)}`}>
                <Clock className="w-3 h-3" />
                {getStatusText(book.due_date)}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">No due date</span>
            )}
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
                  onClick={() => handleReturn(book)}
                  disabled={returningId === book.id}
                >
                  <Check className="w-4 h-4 mr-2" />
                  {returningId === book.id ? "Returning..." : "Mark as Returned"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setExtensionBook(book)}
                  disabled={requestedIds.includes(book.id)}
                >
                  <CalendarClock className="w-4 h-4 mr-2" />
                  {requestedIds.includes(book.id) ? "Request sent" : "Request more time"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      ))}

      {extensionBook && (
        <ExtensionRequestModal
          book={extensionBook}
          onClose={() => setExtensionBook(null)}
          onRequested={() => {
            setRequestedIds((prev) => [...prev, extensionBook.id]);
            setExtensionBook(null);
          }}
        />
      )}
    </div>
  );
}