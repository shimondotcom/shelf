// /s/:id — the covers behind the link Dewey sends in WhatsApp. It opens without
// signing in, on one device only (functions/shared/bookPage.ts). Borrowing goes back to
// the chat, where Dewey knows who is asking.
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import BookFilterBar, { SEARCH_FROM, applyBookFilters, getGenres } from "@/components/BookFilterBar";
import BookGrid from "@/components/BookGrid";
import { LogoMark } from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import { askToBorrow, DEWEY_PHONE, listBooks } from "@/lib/dewey";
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

const chatUrl = (text) => `https://wa.me/${DEWEY_PHONE.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export default function Borrow() {
  const { id } = useParams();
  const [page, setPage] = useState(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");
  const [lender, setLender] = useState("all");

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const { data } = await api.functions.invoke("getBookPage", { id, device: deviceSecret() });
        if (current) setPage({ ...data, books: data.books?.map((b, key) => ({ ...b, key })) });
      } catch (e) {
        console.error("Failed to load the books", e);
        if (current) setPage({ status: "error" });
      }
    })();
    return () => { current = false; };
  }, [id]);

  const books = page?.books || [];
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
            <h1 className="font-fraunces text-3xl font-light mb-1">
              {page.name ? t("Books from {name}", { name: page.name }) : t("Books you can borrow")}
            </h1>
            <p className="text-muted-foreground text-sm mb-6">
              {tn(books.length, "{count} book is free to borrow. Tap it and press send, and Dewey will ask for you.", "{count} books are free to borrow. Tap one and press send, and Dewey will ask for you.")}
            </p>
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
                <a key={book.key} href={chatUrl(askToBorrow(book, lang))} className="flex flex-col group">
                  <div className="aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm">
                    {book.cover
                      ? <img src={book.cover} alt="" loading="lazy" className="w-full h-full object-cover" />
                      : <span className="w-full h-full flex items-center justify-center text-3xl">📖</span>}
                  </div>
                  <p className="text-sm font-medium leading-tight line-clamp-2 mt-2"><bdi>{book.title}</bdi></p>
                  {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
                  {book.owner !== page.name && <p className="text-xs text-muted-foreground truncate mt-0.5">{t("{ownerName}'s shelf", { ownerName: book.owner })}</p>}
                  <span className="mt-auto pt-2">
                    <span className="flex items-center justify-center h-8 rounded-md bg-primary text-primary-foreground text-xs font-medium group-hover:bg-primary/90">{t("Ask to borrow")}</span>
                  </span>
                </a>
              )}
            </BookGrid>
          </>
        )}
      </main>
    </div>
  );
}
