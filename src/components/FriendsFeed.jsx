import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { Users, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import CheckoutModal from "./CheckoutModal";
import SuggestedUsers from "./SuggestedUsers";
import BookDetailModal from "./BookDetailModal";
import BookFilterBar, { applyBookFilters, getGenres } from "./BookFilterBar";
import PullToRefresh from "./PullToRefresh";
import ResponsiveSelect from "./ResponsiveSelect";
import { t, tn } from "@/i18n";

const statusDot = { available: "bg-green-400", checked_out: "bg-amber-400" };
const statusLabel = { available: t("Available"), checked_out: t("Borrowed") };

// A book counts as "newly added" if it was created within the last 7 days.
const isNewBook = (book) => {
  if (!book.created_date) return false;
  const daysSince = (Date.now() - new Date(book.created_date).getTime()) / (1000 * 60 * 60 * 24);
  return daysSince <= 7;
};

export default function FriendsFeed() {
  const { user } = useAuth();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [friendCount, setFriendCount] = useState(0);
  const [groupCount, setGroupCount] = useState(0);
  const [borrowBook, setBorrowBook] = useState(null);
  const [detailBook, setDetailBook] = useState(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");
  const [sort, setSort] = useState("recent");
  const [friend, setFriend] = useState("all");

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.functions.invoke('getFriendBooks', {});
      const { libraries: friendLibs = [], books: friendBooks = [], friendCount: fc = 0, groupCount: gc = 0 } = res.data || {};

      setFriendCount(fc);
      setGroupCount(gc);

      const enriched = friendBooks.map((b) => ({
        ...b,
        ownerName: b.ownerName || friendLibs.find((l) => l.id === b.library_id)?.owner_name || t("A friend"),
        libraryName: friendLibs.find((l) => l.id === b.library_id)?.name || "",
      }));

      setBooks(enriched);
    } catch (e) {
      console.error("Failed to load friends feed", e);
    } finally {
      setLoading(false);
    }
  };

  const handleBorrowed = (updated) => {
    setBooks((prev) => prev.map((b) => b.id === updated.id ? { ...b, ...updated } : b));
    setBorrowBook(null);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const noSources = friendCount === 0 && groupCount === 0;
  const noBooks = !noSources && books.length === 0;

  // Distinct friend (owner) names for the "borrow from" filter.
  const friendNames = [...new Set(books.map((b) => b.ownerName).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  const scoped = friend === "all" ? books : books.filter((b) => b.ownerName === friend);
  const filtered = applyBookFilters(scoped, { query, genre, sort });

  const friendFilter = friendNames.length > 1 ? (
    <ResponsiveSelect
      value={friend}
      onValueChange={setFriend}
      placeholder={t("Lender")}
      label={t("Filter by lender")}
      triggerClassName="w-full sm:w-44"
      options={[
        { value: "all", label: t("Everyone") },
        ...friendNames.map((name) => ({ value: name, label: name })),
      ]}
    />
  ) : null;

  return (
    <>
      <SuggestedUsers onAdded={load} />

      {noSources ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <h3 className="font-fraunces text-lg font-medium mb-1">{t("No books to borrow yet")}</h3>
          <p className="text-muted-foreground text-sm mb-5 max-w-xs mx-auto">
            {t("Add a friend, or join a lending group to see books you can request without a friendship.")}
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <Link to="/friends">
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">{t("Add Friends")}</Button>
            </Link>
            <Link to="/groups">
              <Button variant="outline">{t("Lending groups")}</Button>
            </Link>
          </div>
        </div>
      ) : noBooks ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <div className="text-4xl mb-3">📭</div>
          <h3 className="font-fraunces text-lg font-medium mb-1">{t("No books here yet")}</h3>
          <p className="text-muted-foreground text-sm">{t("Check back soon — or invite more friends!")}</p>
        </div>
      ) : (
        <PullToRefresh onRefresh={load}>
      <BookFilterBar
        query={query}
        onQueryChange={setQuery}
        genre={genre}
        onGenreChange={setGenre}
        sort={sort}
        onSortChange={setSort}
        genres={getGenres(books)}
        extraControl={friendFilter}
      />
      {/* Desktop: friend filter gets its own full-width-ish control below the bar. On mobile it's inline with sort. */}
      {friendFilter && (
        <div className="hidden sm:block mb-4 -mt-1 sm:max-w-xs">
          {friendFilter}
        </div>
      )}
      <p className="text-xs text-muted-foreground mb-4">
        {t(groupCount > 0 ? "{shown} of {books} from {friends} and {groups}" : "{shown} of {books} from {friends}", {
          shown: filtered.length,
          books: tn(books.length, "{count} book", "{count} books"),
          friends: tn(friendCount, "{count} friend", "{count} friends"),
          groups: tn(groupCount, "{count} group", "{count} groups"),
        })}
      </p>
      {filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm">{t("No books match your filters.")}</div>
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {filtered.map((book) => (
          <div key={book.id} className="flex flex-col">
            <button
              type="button"
              onClick={() => setDetailBook(book)}
              className="relative aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm text-start transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {book.cover_image ? (
                <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
              )}
              <div className={`absolute top-1.5 end-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm ${statusDot[book.status] || "bg-muted"}`} />
              {isNewBook(book) && (
                <span className="absolute top-1.5 start-1.5 bg-primary text-primary-foreground text-[10px] font-semibold px-1.5 py-0.5 rounded-full shadow-sm">
                  {t("New")}
                </span>
              )}
            </button>
            <div className="mt-2 flex-1">
              <button
                type="button"
                onClick={() => setDetailBook(book)}
                className="text-start w-full hover:text-primary transition-colors"
              >
                <p className="text-sm font-medium leading-tight line-clamp-2"><bdi>{book.title}</bdi></p>
              </button>
              {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{t("{ownerName}'s shelf", { ownerName: book.ownerName })}</p>
              {book.source === "group" ? (
                <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-primary/10 text-primary max-w-full">
                  <UsersRound className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{book.group_name}</span>
                </span>
              ) : (
                <span className="inline-flex items-center mt-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {t("Friend")}
                </span>
              )}
            </div>
            {book.status === "available" ? (
              <Button
                size="sm"
                className="mt-2 w-full bg-primary text-primary-foreground hover:bg-primary/90 text-xs h-8"
                onClick={() => setBorrowBook(book)}
              >
                {t("Request")}
              </Button>
            ) : (
              <p className="text-xs mt-2 font-medium text-muted-foreground text-center py-1">
                {statusLabel[book.status] || book.status}
              </p>
            )}
          </div>
        ))}
      </div>
      )}
        </PullToRefresh>
      )}

      {detailBook && (
      <BookDetailModal
        book={detailBook}
        onBorrow={(b) => { setDetailBook(null); setBorrowBook(b); }}
        onClose={() => setDetailBook(null)}
      />
    )}

    {borrowBook && (
      <CheckoutModal
        book={borrowBook}
        isOwner={false}
        onUpdated={handleBorrowed}
        onClose={() => setBorrowBook(null)}
      />
    )}
    </>
  );
}