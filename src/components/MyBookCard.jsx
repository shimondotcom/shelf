import { useState } from "react";
import { BookMarked, BookOpen, BookOpenCheck, Camera, HandHelping, Info, Loader2, MoreHorizontal, Trash2, Undo2 } from "lucide-react";
import { api, supabase } from "@/api/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import BookDetailModal from "@/components/BookDetailModal";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { t } from "@/i18n";
import { personName } from "@/lib/personName";
import { photoToSend } from "@/lib/squarePhoto";

// A book on your own shelf. Tapping the cover lends it or takes it back; the rest is in
// the menu. Only books you can't lend right now say so. A book without a cover offers to take one.
export default function MyBookCard({ book, onLend, onUpdated, onDeleted }) {
  const confirm = useConfirm();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [addingCover, setAddingCover] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const lent = book.status === "checked_out";
  const reading = book.status === "personal";

  const toggleReading = async () => {
    setBusy(true);
    try {
      onUpdated(await api.entities.Book.update(book.id, {
        status: reading ? "available" : "personal",
        only_me: false,
        status_updated_at: new Date().toISOString(),
      }));
    } finally {
      setBusy(false);
    }
  };

  // The server cuts the front cover out of the photo (api/agent/cover.js).
  const addCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const failed = (title) => toast({ title, variant: "destructive" });
    setAddingCover(true);
    try {
      const photo = await photoToSend(file).catch(() => null);
      if (!photo) return failed(t("That photo couldn't be opened. Please try another."));
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/agent/cover", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ book_id: book.id, photo }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) onUpdated({ ...book, cover_image: body.cover_image });
      else if (res.status === 422) failed(t("We couldn't see the cover well enough. Take the photo from straight above, with the whole front cover showing and no glare."));
      else if (res.status === 429) failed(t("That's {limit} photos today, which is Shelf's daily limit. Try again tomorrow.", { limit: body.limit }));
      else failed(t("Something went wrong. Please try again."));
    } catch {
      failed(t("Something went wrong. Please try again."));
    } finally {
      setAddingCover(false);
    }
  };

  const remove = async () => {
    const ask = async (body) => (await api.functions.invoke("deleteBook", { book_id: book.id, ...body })).data;
    setBusy(true);
    try {
      let { waiting } = await ask({ check: true });
      for (;;) {
        const names = [...new Set(waiting.map((r) => (r.name === "A member" ? t("A member") : r.name)))].join(", ");
        const ok = await confirm({
          title: t("Delete book?"),
          description: [
            t("\"{title}\" will be permanently removed from your library.", { title: book.title }),
            names && t("Waiting to borrow it: {names}. If you delete it, we'll let them know they can't.", { names }),
          ].filter(Boolean).join(" "),
          confirmText: t("Delete"),
        });
        if (!ok) return;
        const answer = await ask({ requests: waiting.map((r) => r.id) });
        if (answer.deleted) break;
        ({ waiting } = answer); // someone asked for it just now
      }
      onDeleted(book.id);
    } catch {
      toast({ title: t("Couldn't delete the book. Try again in a minute."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const borrower = personName(book.borrower_name, book.borrower_email);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onLend}
        aria-label={`${lent ? t("Return / Manage") : t("Lend Book")}: ${book.title}`}
        className="relative block w-full aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {book.cover_image
          ? <img src={book.cover_image} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
          : <span className="w-full h-full flex items-center justify-center text-3xl">📖</span>}
        {reading && !book.only_me && (
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground">
            <BookOpen className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{t("Reading now")}</span>
          </span>
        )}
      </button>
      {!book.cover_image && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex aspect-[2/3] items-start justify-center p-2">
          <label className="pointer-events-auto flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 py-2 text-xs font-medium shadow-sm hover:bg-secondary focus-within:ring-2 focus-within:ring-ring">
            {addingCover ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" /> : <Camera className="w-3.5 h-3.5 shrink-0" />}
            <span className="truncate">{addingCover ? t("Adding cover…") : t("Add cover")}</span>
            <input type="file" accept="image/*" className="sr-only" disabled={addingCover} onChange={addCover} aria-label={t("Add a cover photo for {title}", { title: book.title })} />
          </label>
        </div>
      )}

      <div className="mt-2 flex items-start gap-1">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium leading-tight line-clamp-2"><bdi>{book.title}</bdi></p>
          {book.author && <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1"><bdi>{book.author}</bdi></p>}
          {lent && (
            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400 truncate">
              {borrower ? t("With {name}", { name: borrower }) : t("Out on Loan")}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={busy}
            aria-label={t("Options for {title}", { title: book.title })}
            className="shrink-0 -mt-1.5 -me-1.5 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="w-4 h-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={onLend}>
              {lent ? <Undo2 className="w-4 h-4 me-2" /> : <HandHelping className="w-4 h-4 me-2" />}
              {lent ? t("Return / Manage") : t("Lend Book")}
            </DropdownMenuItem>
            {!lent && (
              <DropdownMenuItem onClick={toggleReading}>
                {reading ? <BookOpenCheck className="w-4 h-4 me-2" /> : <BookMarked className="w-4 h-4 me-2" />}
                {reading ? t("Done reading") : t("Mark as Reading")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setShowDetails(true)}>
              <Info className="w-4 h-4 me-2" /> {t("Details")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={remove} className="text-destructive focus:text-destructive">
              <Trash2 className="w-4 h-4 me-2" /> {t("Delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {showDetails && <BookDetailModal book={{ ...book, edition_guess: book.needs_isbn }} onClose={() => setShowDetails(false)} />}
    </div>
  );
}
