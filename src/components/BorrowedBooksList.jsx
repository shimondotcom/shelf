import { useState, useEffect } from "react";
import { api } from "@/api/client";
import { BookOpen, Calendar, Clock, Check, CalendarClock, MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import EmptyNote from "@/components/EmptyNote";
import { parseDueDate, getDueStatusColor, getDueStatusText } from "@/lib/loanDates";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ExtensionRequestModal from "./ExtensionRequestModal.jsx";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { getBorrowed } from "@/lib/preload";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { formatDate, t } from "@/i18n";

export default function BorrowedBooksList({ onReturned, onCount }) {
  const confirm = useConfirm();
  const [books, setBooks] = useRemembered("borrowed", []);
  const [loading, setLoading] = useState(!isRemembered("borrowed"));
  const [returningId, setReturningId] = useState(null);
  const [extensionBook, setExtensionBook] = useState(null);
  const [requestedIds, setRequestedIds] = useState([]);
  const [awaitingIds, setAwaitingIds] = useState([]);
  const [readingIds, setReadingIds] = useState([]);

  useEffect(() => {
    load();
    api.functions.invoke("getMyReading", {}).then(({ data }) => setReadingIds(data.reading.map((r) => r.book_id))).catch(() => {});
  }, []);

  useEffect(() => { onCount?.(books.length); }, [books.length]);

  const handleReturn = async (book) => {
    const ok = await confirm({
      title: t("Mark as returned?"),
      description: t("Confirm that you've returned \"{title}\" to its owner.", { title: book.title }),
      confirmText: t("Mark Returned"),
      destructive: false,
    });
    if (!ok) return;
    setReturningId(book.id);
    try {
      const res = await api.functions.invoke("returnBook", { book_id: book.id });
      // With a deposit, the owner confirms the return before the loan closes.
      if (res?.data?.awaiting_owner) {
        setAwaitingIds((prev) => [...prev, book.id]);
        return;
      }
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
      onReturned?.();
    } catch (e) {
      alert(e?.response?.data?.error || t("Couldn't mark this book as returned. Please try again."));
    } finally {
      setReturningId(null);
    }
  };

  // Shows under "Reading now" on their shelf, and Dewey knows it too.
  const markReading = async (book) => {
    try {
      await api.functions.invoke("updateReading", { action: "update", book_id: book.id });
      setReadingIds((prev) => [...prev, book.id]);
    } catch (e) {
      alert(e?.response?.data?.error || t("Something went wrong. Please try again."));
    }
  };

  const load = async () => {
    try {
      setBooks(await getBorrowed());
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
      <EmptyNote icon={BookOpen} title={t("No borrowed books")}>
        {t("Books you borrow from friends' shelves will appear here.")}
      </EmptyNote>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden">
      {/* Table Header */}
      <div className="hidden md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8.25rem_9.5rem_2rem] gap-4 px-4 py-3 bg-muted/50 rounded-t-xl text-xs font-medium text-muted-foreground border-b border-border">
        <div>{t("Book")}</div>
        <div>{t("From")}</div>
        <div>{t("Due Date")}</div>
        <div>{t("Status")}</div>
        <div />
      </div>

      {/* Table Rows */}
      {books.map((book) => (
        <div key={book.id} className="grid grid-cols-[minmax(0,1fr)_2rem] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8.25rem_9.5rem_2rem] gap-x-3 gap-y-2 md:gap-4 px-4 py-4 bg-card border-b border-border last:border-0 hover:bg-accent/30 transition-colors items-center">
          {/* Book */}
          <div className="col-start-1 row-start-1 md:col-start-auto md:row-start-auto flex items-center gap-3">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
            ) : (
              <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
            )}
            <div className="min-w-0">
              <p className="font-medium text-sm leading-snug line-clamp-2"><bdi>{book.title}</bdi></p>
              {book.author && <p className="text-xs text-muted-foreground truncate"><bdi>{book.author}</bdi></p>}
            </div>
          </div>

          {/* From (owner) */}
          <div className="col-span-2 row-start-2 ps-[52px] flex flex-wrap items-center gap-x-4 gap-y-1.5 md:contents">
            <div className="min-w-0 basis-full sm:basis-auto sm:me-2 md:me-0">
              <p className="text-sm font-medium truncate">{book.owner_name || t("Unknown")}</p>
              {book.library_name && <p className="text-xs text-muted-foreground truncate">{book.library_name}</p>}
              {readingIds.includes(book.id) && <p className="text-xs font-medium text-primary">{t("Reading now")}</p>}
              {awaitingIds.includes(book.id) && <p className="text-xs text-purple-700">{t("Waiting for the owner to confirm the return")}</p>}
            </div>

            {/* Due Date */}
            <div className="whitespace-nowrap">
              {book.due_date ? (
                <div className="flex items-center gap-1.5 text-sm">
                  <Calendar className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                  <span>{formatDate(parseDueDate(book.due_date), "MMM d, yyyy")}</span>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              )}
            </div>

            {/* Status */}
            <div className="whitespace-nowrap">
              {book.due_date ? (
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${getDueStatusColor(book.due_date)}`}>
                  <Clock className="w-3 h-3" />
                  {getDueStatusText(book.due_date)}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">{t("No due date")}</span>
              )}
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
                {!readingIds.includes(book.id) && (
                  <DropdownMenuItem onClick={() => markReading(book)}>
                    <BookOpen className="w-4 h-4 me-2" /> {t("I'm reading this")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onClick={() => handleReturn(book)}
                  disabled={returningId === book.id || awaitingIds.includes(book.id)}
                >
                  <Check className="w-4 h-4 me-2" />
                  {returningId === book.id ? t("Returning...") : t("Mark as Returned")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setExtensionBook(book)}
                  disabled={requestedIds.includes(book.id)}
                >
                  <CalendarClock className="w-4 h-4 me-2" />
                  {requestedIds.includes(book.id) ? t("Request sent") : t("Request more time")}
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