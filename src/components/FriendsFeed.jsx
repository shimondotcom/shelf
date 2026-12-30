import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useOnReturn } from "@/hooks/useOnReturn";
import { MapPin, MapPinned, Star, Users, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import CheckoutModal from "./CheckoutModal";
import DetailsHint from "./DetailsHint";
import BookDetailModal from "./BookDetailModal";
import BookFilterBar, { applyBookFilters, getGenres } from "./BookFilterBar";
import BookGrid from "./BookGrid";
import NearMePrompt from "./NearMePrompt";
import NewBadge from "./NewBadge";
import AreaHint from "./AreaHint";
import ShareNearby from "./ShareNearby";
import PullToRefresh from "./PullToRefresh";
import WantStar from "./WantStar";
import { useWants } from "@/hooks/useWants";
import { cn } from "@/lib/utils";
import { shelfOf } from "@/lib/nearby";
import { getFeed } from "@/lib/preload";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { t, tn } from "@/i18n";

const statusDot = { available: "bg-green-400", checked_out: "bg-amber-400" };
const statusLabel = { available: t("Available"), checked_out: t("Borrowed") };

export default function FriendsFeed() {
  const { user } = useAuth();
  const [{ books, friendCount, groupCount, area, shareNearby }, setFeed] = useRemembered("feed", { books: [], friendCount: 0, groupCount: 0 });
  const [loading, setLoading] = useState(!isRemembered("feed"));
  const [borrowBook, setBorrowBook] = useState(null);
  const [detailBook, setDetailBook] = useState(null);
  // A title searched for on the map comes along.
  const { search } = useLocation();
  const [query, setQuery] = useState(() => new URLSearchParams(search).get("q") || "");
  const [genre, setGenre] = useState("all");
  const [sort, setSort] = useState("recent");
  const [friend, setFriend] = useState("all");
  const [distance, setDistance] = useState("all");
  const [wantOnly, setWantOnly] = useState(false);
  const wants = useWants(books);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user?.email]);

  // The spinner is only for the first load; later ones update the books in place.
  const load = async () => {
    try {
      setFeed(await getFeed());
    } catch (e) {
      console.error("Failed to load friends feed", e);
    } finally {
      setLoading(false);
    }
  };

  useOnReturn(() => { if (user) { load(); wants.reload(); } });

  const handleBorrowed = (updated) => {
    setFeed((prev) => ({ ...prev, books: prev.books.map((b) => b.id === updated.id ? { ...b, ...updated } : b) }));
    setBorrowBook(null);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const fromNearby = books.some((b) => b.source === "nearby");
  const noSources = friendCount === 0 && groupCount === 0 && !fromNearby;
  const noBooks = !noSources && books.length === 0;

  // Distinct friend (owner) names for the "borrow from" filter.
  const friendNames = [...new Set(books.map((b) => b.ownerName).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  const scoped = friend === "all" ? books : books.filter((b) => b.ownerName === friend);
  const nearOnly = distance === "near";
  const askArea = nearOnly && !area;
  const inReach = nearOnly ? scoped.filter((b) => b.near) : scoped;
  const filtered = applyBookFilters(wantOnly ? inReach.filter(wants.has) : inReach, { query, genre, sort });

  const lentOut = books.filter((b) => b.status === "checked_out").length;
  const narrowed = query.trim() || genre !== "all" || friend !== "all" || nearOnly;
  const filtering = narrowed || wantOnly;
  // On the list, but nobody they know has it. Only the list by itself shows them.
  const missing = wantOnly && !narrowed ? wants.missing : [];

  return (
    <>
      <ShareNearby share={shareNearby} onChanged={load} className="mb-4" />
      {noSources ? (
        <div className="text-center px-4 py-10 border border-dashed border-border rounded-2xl">
          <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <h3 className="font-fraunces text-lg font-medium mb-1">{t("No books to borrow yet")}</h3>
          <p className="text-muted-foreground text-sm mb-5 max-w-xs mx-auto">
            {t("Look for shelves near you on the map, or add a friend.")}
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <Button asChild className="gap-2"><Link to="/bookcases"><MapPinned className="w-4 h-4" />{t("Shelves near you")}</Link></Button>
            <Button asChild variant="outline"><Link to="/friends">{t("Add Friends")}</Link></Button>
          </div>
        </div>
      ) : noBooks ? (
        <div className="text-center px-4 py-10 border border-dashed border-border rounded-2xl">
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
        lender={friendNames.length > 1 ? { value: friend, onChange: setFriend, names: friendNames } : null}
        near={{ value: distance, onChange: setDistance }}
      />
      <div className="flex items-center justify-between gap-3 mb-4">
      {!askArea && <p className="text-sm text-muted-foreground">
        {!filtering ? (
          <>
            {tn(books.length, "{count} book", "{count} books")}
            {lentOut > 0 && <> · {t("{count} lent out", { count: lentOut })}</>}
          </>
        ) : fromNearby ? t("{shown} of {books}", { shown: filtered.length, books: tn(books.length, "{count} book", "{count} books") }) : t(groupCount > 0 ? "{shown} of {books} from {friends} and {groups}" : "{shown} of {books} from {friends}", {
          shown: filtered.length,
          books: tn(books.length, "{count} book", "{count} books"),
          friends: tn(friendCount, "{count} friend", "{count} friends"),
          groups: tn(groupCount, "{count} group", "{count} groups"),
        })}
      </p>}
      <button
        type="button"
        aria-pressed={wantOnly}
        onClick={() => setWantOnly((on) => !on)}
        className={cn(
          "min-h-10 ms-auto shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          wantOnly ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted",
        )}
      >
        <Star className={cn("w-4 h-4", wantOnly ? "fill-current" : wants.count > 0 && "fill-amber-400 text-amber-400")} />
        {t("Want to read")}
        {wants.count > 0 && <span className="text-xs opacity-80">{wants.count}</span>}
      </button>
      </div>
      {askArea ? <NearMePrompt onSaved={load} /> : filtered.length === 0 ? missing.length === 0 && (
        <div className="text-center py-12 text-muted-foreground text-sm">
          {wantOnly && wants.count === 0 ? t("Tap the star on a book you want to read, and it shows up here. Only you see this list.") : t("No books match your filters.")}
        </div>
      ) : (
      <>
      {!area && !filtering && shareNearby !== null && <AreaHint onSaved={load} />}
      <BookGrid books={filtered} className="gap-4 md:gap-x-5 md:gap-y-6">
        {(book) => (
          <div key={book.id} className="flex flex-col">
            <div className="relative">
            <button
              type="button"
              onClick={() => setDetailBook(book)}
              className="relative block w-full aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm text-start transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {book.cover_image ? (
                <img src={book.cover_image} alt={book.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
              )}
              <div className={`absolute top-1.5 end-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm ${statusDot[book.status] || "bg-muted"}`} />
              <NewBadge book={book} />
              <DetailsHint />
            </button>
            <WantStar title={book.title} on={wants.has(book)} onToggle={() => wants.toggle(book)} className="absolute bottom-0 end-0" />
            </div>
            <div className="mt-2 flex-1">
              <button
                type="button"
                onClick={() => setDetailBook(book)}
                className="block text-start w-full hover:text-primary transition-colors"
              >
                <p className="text-sm font-medium leading-tight line-clamp-2"><bdi>{book.title}</bdi></p>
              </button>
              {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{shelfOf(book)}</p>
              {(book.area || book.near) && (
                <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{book.area ? <bdi>{book.area}</bdi> : t("Near you")}</span>
                </p>
              )}
              {book.source === "group" ? (
                <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-primary/10 text-primary max-w-full">
                  <UsersRound className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{book.group_name}</span>
                </span>
              ) : book.source === "nearby" ? null : (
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
        )}
      </BookGrid>
      </>
      )}
      {missing.length > 0 && !askArea && (
        <section className={cn(filtered.length > 0 && "mt-8")}>
          <p className="text-sm text-muted-foreground mb-2">{t("Nobody you know has these yet. We'll tell you when someone does.")}</p>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {missing.map((wish) => (
              <li key={wish.id} className="flex items-center gap-2 ps-4 pe-1 py-1">
                <span className="flex-1 min-w-0 truncate text-sm">
                  <bdi className="font-medium">{wish.title}</bdi>
                  {wish.author && <span className="text-muted-foreground ms-2"><bdi>{wish.author}</bdi></span>}
                </span>
                <WantStar title={wish.title} on onToggle={() => wants.drop(wish)} />
              </li>
            ))}
          </ul>
        </section>
      )}
        </PullToRefresh>
      )}

      {detailBook && (
      <BookDetailModal
        book={detailBook}
        star={<WantStar title={detailBook.title} on={wants.has(detailBook)} onToggle={() => wants.toggle(detailBook)} />}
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