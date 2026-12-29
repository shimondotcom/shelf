// /s/:id — the covers behind the link Dewey sends in WhatsApp. It opens without
// signing in, on one device only (functions/shared/bookPage.ts). Borrowing goes back to
// the chat, where Dewey knows who is asking.
//
// For most people it's the first they see of Shelf, so it starts with who is lending and three
// books worth reading. Someone with no books here is asked for a photo of theirs only after
// they've asked for a book or starred one (Shimon, 29 December 2026).
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Camera, MessageCircle, Play, Star, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import BookFilterBar, { SEARCH_FROM, applyBookFilters, getGenres } from "@/components/BookFilterBar";
import BookGrid from "@/components/BookGrid";
import { LogoMark } from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import ShelfVideo, { CARD } from "@/components/landing/ShelfVideo";
import WantStar from "@/components/WantStar";
import { countVideo } from "@/lib/countVideo";
import { askToBorrow, DEWEY_CHAT, listBooks } from "@/lib/dewey";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";
import { lang, t, tn } from "@/i18n";

const DEVICE_KEY = "shelf_borrow_device";

function deviceSecret() {
  let secret = localStorage.getItem(DEVICE_KEY);
  if (!secret) {
    secret = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEVICE_KEY, secret);
  }
  return secret;
}

const chatUrl = (text) => `${DEWEY_CHAT}?text=${encodeURIComponent(text)}`;

// People who gave no name.
const UNNAMED = ["A member", "Friend from WhatsApp"];
// "Dana", or both names of two people who share a shelf.
const shortName = (name) => (name.includes(" & ") ? name : name.split(/\s+/)[0]);

// "Dana, Noa and 12 others in TLV Book Swap are lending 58 books, free."
function whoLends({ name, in_group: inGroup }, owners, count) {
  const named = owners.filter((o) => !UNNAMED.includes(o)).slice(0, 2).map(shortName);
  if (!named.length) return name ? t("Books from {name}", { name }) : t("Books you can borrow");
  if (owners.length === 1 && !named[0].includes(" & ")) {
    return tn(count, "{name} is lending you {count} book, free.", "{name} is lending you {count} books, free.", { name: named[0] });
  }
  const others = owners.length - named.length;
  const names = others
    ? tn(others, "{names} and {count} other", "{names} and {count} others", { names: named.join(", ") })
    : new Intl.ListFormat(lang).format(named);
  return inGroup
    ? tn(count, "{names} in {group} are lending {count} book, free.", "{names} in {group} are lending {count} books, free.", { names, group: name })
    : tn(count, "{names} are lending you {count} book, free.", "{names} are lending you {count} books, free.", { names });
}

function Cover({ book, className }) {
  return (
    <span className={cn("block aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm", className)}>
      {book.cover
        ? <img src={book.cover} alt="" loading="lazy" className="w-full h-full object-cover" />
        : <span className="w-full h-full flex items-center justify-center text-3xl">📖</span>}
    </span>
  );
}

// A picture from the video on a wide card, so nobody misses it (Shimon, 29 December 2026), and low
// enough that the first book still shows. A tap plays it right here, with sound.
function HowItWorks() {
  const [open, setOpen] = useState(false);
  if (open) return <div className="mt-4"><ShelfVideo withSound /></div>;
  return (
    <button
      type="button"
      onClick={() => { setOpen(true); countVideo(); }}
      className="group mt-4 w-full max-w-md flex items-center gap-4 rounded-2xl border border-border bg-card p-2.5 text-start shadow-sm transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="relative w-36 shrink-0">
        <img src={CARD} alt="" className="block w-full aspect-video rounded-xl object-cover" />
        <span className="absolute bottom-1.5 end-1.5 w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
          <Play className="w-4 h-4 translate-x-px fill-current" />
        </span>
      </span>
      <span className="font-medium leading-snug text-balance">{t("How it works, in 1 minute")}</span>
    </button>
  );
}

// One of the three at the top: big enough to read why, with both things to do in words.
function Pick({ book, why, onAsk, onStar }) {
  return (
    <li className="flex gap-3 rounded-2xl border border-border bg-card p-3">
      <Cover book={book} className="w-20 shrink-0 self-start" />
      <div className="min-w-0 flex-1 flex flex-col">
        <p className="font-medium leading-tight line-clamp-2"><bdi>{book.title}</bdi></p>
        {book.author && <p className="text-sm text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
        {why && <p className="text-sm mt-1.5 line-clamp-2">{why}</p>}
        <p className="text-xs text-muted-foreground truncate mt-1.5">{t("{ownerName}'s shelf", { ownerName: t(book.owner) })}</p>
        <div className="flex flex-wrap gap-2 mt-auto pt-3">
          <Button asChild size="sm" className="h-9 px-2.5">
            <a href={chatUrl(askToBorrow(book, lang))} onClick={() => onAsk(book)}>{t("Ask to borrow")}</a>
          </Button>
          <Button variant="outline" size="sm" className="h-9 px-2.5 gap-1.5" aria-pressed={book.starred} aria-label={`${t("Want to read")}: ${book.title}`} onClick={() => onStar(book)}>
            <Star className={cn("w-4 h-4", book.starred && "fill-amber-400 text-amber-400")} /> {t("Want to read")}
          </Button>
        </div>
      </div>
    </li>
  );
}

// After they asked for a book or starred one: now they've seen what it's for.
function AskForBooks({ after, onClose }) {
  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="max-w-md mx-auto rounded-2xl border border-border bg-card shadow-xl p-4">
        <div className="flex items-start gap-2">
          <p className="flex-1 text-sm">
            {after.starred
              ? t("Saved. Dewey will remember it for you.")
              : t("Press send in WhatsApp, and Dewey will ask for you.")}
          </p>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="-m-2 p-2 text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <p className="font-medium mt-1">{t("Got books others would like?")}</p>
        <p className="text-sm text-muted-foreground mt-0.5">{t("Take one photo of your shelf, send it to Dewey, and he adds the books for you.")}</p>
        <Button asChild className="w-full mt-3 gap-1.5">
          <a href={DEWEY_CHAT}><Camera className="w-4 h-4" /> {t("Send a photo")}</a>
        </Button>
      </div>
    </div>
  );
}

export default function Borrow() {
  const { id } = useParams();
  const { toast } = useToast();
  const [page, setPage] = useState(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");
  const [lender, setLender] = useState("all");
  const [picks, setPicks] = useState([]); // null while they're being chosen
  const [after, setAfter] = useState(null); // the book they just asked for or starred

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const { data } = await api.functions.invoke("getBookPage", { id, device: deviceSecret(), lang });
        if (!current) return;
        setPage(data);
        if (data.status !== "ok") return;
        setPicks(data.picks);
        if (data.picks) return;
        const chosen = await api.functions.invoke("getBookPage", { id, device: deviceSecret(), lang, pick: true })
          .catch((e) => { console.error("Failed to choose books", e); return null; });
        if (current) setPicks(chosen?.data?.picks || []);
      } catch (e) {
        console.error("Failed to load the books", e);
        if (current) setPage({ status: "error" });
      }
    })();
    return () => { current = false; };
  }, [id]);

  const setStar = (book, starred) =>
    setPage((p) => ({ ...p, books: p.books.map((b) => (b.id === book.id ? { ...b, starred } : b)) }));
  const star = async (book) => {
    const want = !book.starred;
    setStar(book, want);
    setAfter(want ? { starred: true } : null);
    try {
      const { data } = await api.functions.invoke("getBookPage", { id, device: deviceSecret(), book_id: book.id, want });
      if (data.status !== "ok") throw new Error(data.status);
    } catch (e) {
      console.error("Failed to save the star", e);
      setStar(book, !want);
      setAfter(null);
      toast({ description: t("Something went wrong. Please try again."), variant: "destructive" });
    }
  };
  const asked = () => setAfter({ starred: false });

  const books = page?.books || [];
  const top = picks?.map((p) => ({ ...p, book: books.find((b) => b.id === p.id) })).filter((p) => p.book);
  const lenders = [...new Set(books.map((b) => b.owner))].sort((a, b) => a.localeCompare(b));
  const filtering = query.trim() || genre !== "all" || lender !== "all";
  // The function mixes the lenders, so one person's books don't fill the top: keep its order.
  const shown = filtering
    ? applyBookFilters(lender === "all" ? books : books.filter((b) => b.owner === lender), { query, genre })
    : books;
  const problem = page && page.status !== "ok" && {
    expired: t("This link has expired. Text Dewey \"books\" for a new one."),
    other_device: t("This link already opened on another device. Text Dewey \"books\" for your own."),
    gone: t("You're no longer connected, so these books aren't shared with you."),
  }[page.status];

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-2">
          <LogoMark className="w-7 h-7" />
          <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          <LanguageToggle className="ms-auto" />
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-4 py-8">
        {!page ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
          </div>
        ) : page.status !== "ok" ? (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">📚</div>
            <p className="text-muted-foreground max-w-xs mx-auto mb-5">{problem || t("Something went wrong. Please try again.")}</p>
            <a href={chatUrl(listBooks(lang))}>
              <Button className="gap-1.5"><MessageCircle className="w-4 h-4" /> {t("Text Dewey")}</Button>
            </a>
          </div>
        ) : (
          <>
            <h1 className="font-fraunces text-2xl sm:text-3xl font-light leading-snug mb-2 max-w-2xl">
              {whoLends(page, [...new Set(books.map((b) => b.owner))], books.length)}
            </h1>
            <p className="text-muted-foreground text-sm">
              {t("Ask for a book and press send, and Dewey will ask its owner. Or star it for later.")}
            </p>
            <HowItWorks />
            {(!top || top.length > 0) && (
              <section className="mt-6 mb-10">
                <h2 className="font-fraunces text-xl mb-3">{t("Good ones to start with")}</h2>
                <ul className="grid gap-3 lg:grid-cols-3" aria-busy={!top}>
                  {top
                    ? top.map(({ book, why }) => <Pick key={book.id} book={book} why={why} onAsk={asked} onStar={star} />)
                    : [0, 1, 2].map((i) => <li key={i} className="h-[170px] rounded-2xl bg-muted animate-pulse motion-reduce:animate-none" />)}
                </ul>
              </section>
            )}
            {(!top || top.length > 0)
              ? <h2 className="font-fraunces text-xl mb-3">{t("All {count} books", { count: books.length })}</h2>
              : <div className="h-5" />}
            {books.length >= SEARCH_FROM && (
              <BookFilterBar
                query={query}
                onQueryChange={setQuery}
                genre={genre}
                onGenreChange={setGenre}
                genres={getGenres(books)}
                lender={lenders.length > 1 ? { value: lender, onChange: setLender, names: lenders } : null}
              />
            )}
            {filtering && (shown.length > 0
              ? <p className="text-sm text-muted-foreground mb-4">{tn(shown.length, "{count} book", "{count} books")}</p>
              : <p className="text-center py-12 text-muted-foreground text-sm">{t("No books match your filters.")}</p>)}
            <BookGrid books={shown} className="gap-4 md:gap-x-5 md:gap-y-6">
              {(book) => (
                <div key={book.id} className="relative flex flex-col">
                  <a href={chatUrl(askToBorrow(book, lang))} onClick={asked} className="flex flex-col flex-1 group">
                    <Cover book={book} />
                    <p className="text-sm font-medium leading-tight line-clamp-2 mt-2"><bdi>{book.title}</bdi></p>
                    {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
                    {book.owner !== page.name && <p className="text-xs text-muted-foreground truncate mt-0.5">{t("{ownerName}'s shelf", { ownerName: t(book.owner) })}</p>}
                    <span className="mt-auto pt-2">
                      <span className="flex items-center justify-center h-8 rounded-md bg-primary text-primary-foreground text-xs font-medium group-hover:bg-primary/90">{t("Ask to borrow")}</span>
                    </span>
                  </a>
                  <WantStar title={book.title} on={book.starred} onToggle={() => star(book)} className="absolute top-0 end-0" />
                </div>
              )}
            </BookGrid>
          </>
        )}
      </main>
      {after && !page.has_books && <AskForBooks after={after} onClose={() => setAfter(null)} />}
    </div>
  );
}
