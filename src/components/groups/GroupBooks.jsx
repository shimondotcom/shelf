import { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import BookDetailModal from "@/components/BookDetailModal";
import BookFilterBar, { SEARCH_FROM, applyBookFilters, getGenres } from "@/components/BookFilterBar";
import CheckoutModal from "@/components/CheckoutModal";
import DetailsHint from "@/components/DetailsHint";
import EmptyNote from "@/components/EmptyNote";
import NewBadge from "@/components/NewBadge";
import WantStar from "@/components/WantStar";
import { useWants } from "@/hooks/useWants";
import { Button } from "@/components/ui/button";
import { rich, t, tn } from "@/i18n";

// Books the group's members share. Any member can ask for one, once the group is open. closed:
// it isn't yet (GroupGoal.jsx), so these are the ones that are waiting.
export default function GroupBooks({ books, groupId, closed = false, onBorrowed }) {
  const [borrowBook, setBorrowBook] = useState(null);
  const [detailBook, setDetailBook] = useState(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");
  const [sort, setSort] = useState("recent");
  const [lender, setLender] = useState("all");
  const wants = useWants(books);

  const addYours = <Link to="/dashboard?tab=my-library" className="text-primary underline underline-offset-4" />;

  if (books.length === 0 && closed) {
    return (
      <EmptyNote icon={BookOpen} title={t("No books are waiting yet")}>
        {rich("<0>Add some of yours</0>, so there's something to borrow when the group opens.", {}, [addYours])}
      </EmptyNote>
    );
  }
  if (books.length === 0) {
    return (
      <EmptyNote icon={BookOpen} title={t("No books shared with this group yet")}>
        {t("Books members own appear here automatically as soon as they join — nothing to set up book by book.")}
      </EmptyNote>
    );
  }

  const named = books.map((b) => ({ ...b, ownerName: b.owner_name || t("A member") }));
  const lenders = [...new Set(named.map((b) => b.ownerName))].sort((a, b) => a.localeCompare(b));
  // Your own books are part of what the group sees, but you came for the others.
  const shown = applyBookFilters(lender === "all" ? named : named.filter((b) => b.ownerName === lender), { query, genre, sort })
    .sort((a, b) => a.mine - b.mine);

  // Browse leaves your own books out, so say how many of these they are.
  const mine = books.filter((b) => b.mine).length;

  return (
    <>
      {closed && (
        <p className="text-sm text-muted-foreground mb-4">
          {tn(books.length, "{count} book is waiting. You can ask for it when the group opens.", "{count} books are waiting. You can ask for them when the group opens.")}{" "}
          {!mine && rich("<0>Add some of yours</0>", {}, [addYours])}
        </p>
      )}
      {books.length >= SEARCH_FROM && (
        <BookFilterBar
          query={query}
          onQueryChange={setQuery}
          genre={genre}
          onGenreChange={setGenre}
          sort={sort}
          onSortChange={setSort}
          genres={getGenres(books)}
          lender={lenders.length > 1 ? { value: lender, onChange: setLender, names: lenders } : null}
        />
      )}

      {!closed && mine > 0 && shown.length === books.length && (
        <p className="text-sm text-muted-foreground mb-4">
          {tn(books.length, "{count} book", "{count} books")} · {t("{count} yours", { count: mine })}
        </p>
      )}

      {shown.length === 0 && (
        <p className="text-center py-12 text-muted-foreground text-sm">{t("No books match your filters.")}</p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 md:gap-x-5 md:gap-y-6">
        {shown.map((book) => (
          <div key={book.id} className="flex flex-col">
            <div className="relative">
            <button
              type="button"
              onClick={() => setDetailBook(book)}
              aria-label={`${t("Details")}: ${book.title}`}
              className="relative block w-full aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {book.cover_image ? (
                <img src={book.cover_image} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <span className="w-full h-full flex items-center justify-center text-3xl">📖</span>
              )}
              <NewBadge book={book} />
              <DetailsHint />
            </button>
            {!closed && !book.mine && <WantStar title={book.title} on={wants.has(book)} onToggle={() => wants.toggle(book)} className="absolute bottom-0 end-0" />}
            </div>

            <div className="mt-2 flex-1">
              <button type="button" onClick={() => setDetailBook(book)} className="block w-full text-start hover:text-primary transition-colors">
                <p className="text-sm font-medium leading-tight line-clamp-2"><bdi>{book.title}</bdi></p>
              </button>
              {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {book.mine ? t("Your book") : t("{ownerName}'s shelf", { ownerName: book.ownerName })}
              </p>
            </div>

            {book.status !== "available" ? (
              <p className="text-xs mt-2 font-medium text-amber-700 dark:text-amber-400 py-1.5">{t("On loan")}</p>
            ) : !closed && !book.mine && (
              <Button size="sm" className="mt-2 w-full text-xs h-8" onClick={() => setBorrowBook(book)}>
                {t("Request")}
              </Button>
            )}
          </div>
        ))}
      </div>

      {detailBook && (
        <BookDetailModal
          book={detailBook}
          star={!closed && !detailBook.mine && <WantStar title={detailBook.title} on={wants.has(detailBook)} onToggle={() => wants.toggle(detailBook)} />}
          onBorrow={closed || detailBook.mine ? null : (b) => { setDetailBook(null); setBorrowBook(b); }}
          onClose={() => setDetailBook(null)}
        />
      )}
      {borrowBook && (
        <CheckoutModal
          book={borrowBook}
          isOwner={false}
          groupId={groupId}
          onUpdated={() => { onBorrowed?.(); setBorrowBook(null); }}
          onClose={() => setBorrowBook(null)}
        />
      )}
    </>
  );
}
