import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import BookCard from "../components/BookCard";
import CheckoutModal from "../components/CheckoutModal";
import BookDetailModal from "../components/BookDetailModal";
import JoinWaitlistModal from "../components/JoinWaitlistModal";
import LanguageToggle from "@/components/LanguageToggle";
import { rich, t } from "@/i18n";
import { personName } from "@/lib/personName";

export default function ShelfPage() {
  const { username, locationSlug } = useParams();
  const [library, setLibrary] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [detailBook, setDetailBook] = useState(null);
  const [waitlistBook, setWaitlistBook] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(null);

  useEffect(() => {
    const checkAuth = async () => {
      const authenticated = await api.auth.isAuthenticated();
      setIsAuthenticated(authenticated);
    };
    checkAuth();
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      // Resolve the public shelf via a backend function so visitors can see it
      // regardless of RLS / library visibility settings.
      const res = await api.functions.invoke("getPublicShelf", { username, locationSlug });
      const { library: lib, books: bks = [], owner } = res.data || {};

      if (lib) {
        setLibrary({ ...lib, owner_name: lib.owner_name || owner?.full_name });
        const sorted = [...bks].sort((a, b) => {
          const aAvailable = a.status === "available" ? 0 : 1;
          const bAvailable = b.status === "available" ? 0 : 1;
          return aAvailable - bAvailable;
        });
        setBooks(sorted);
      }
      setLoading(false);
    };
    load();
  }, [username, locationSlug]);

  const handleBookUpdated = (updated) => {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setCheckoutBook(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!library) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col gap-4">
        <div className="text-5xl">📚</div>
        <p className="text-muted-foreground">{t("Shelf not found.")}</p>
        <Link to="/"><Button variant="outline">{t("Go Home")}</Button></Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t("Back")}
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-6 md:mb-8">
          <h1 className="font-fraunces text-3xl md:text-4xl font-light mb-1">{library.name}</h1>
          <p className="text-muted-foreground text-sm">{t("Curated by {ownerName}", { ownerName: personName(library.owner_name, library.owner_email) })}</p>
          {library.address && (
            <div className="flex items-center gap-1 text-muted-foreground text-sm mt-1">
              <MapPin className="w-3.5 h-3.5" />
              {library.address.split(",").slice(-2).join(",").trim()}
            </div>
          )}
          {library.description && (
            <p className="text-muted-foreground mt-3 max-w-xl">{library.description}</p>
          )}
        </div>

        <div className="flex gap-4 mb-8 text-sm text-muted-foreground">
          <span>{rich("<0>{count}</0> books", { count: books.length }, [<strong className="text-foreground font-medium" />])}</span>
          <span>{rich("<0>{count}</0> available", { count: books.filter(b => b.status === "available").length }, [<strong className="text-foreground font-medium" />])}</span>
        </div>

        {books.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-border rounded-xl">
            <div className="text-4xl mb-3">📖</div>
            <p className="text-muted-foreground">{t("No books on this shelf yet.")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {books.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                onCheckout={() => setCheckoutBook(book)}
                onJoinWaitlist={() => setWaitlistBook(book)}
                onClick={() => setDetailBook({ ...book, ownerName: library.owner_name })}
              />
            ))}
          </div>
        )}

        {/* CTA to create own library - only for logged-out users */}
        {isAuthenticated === false && (
          <div className="mt-16 mb-8 text-center">
            <div className="bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 rounded-2xl p-8 max-w-2xl mx-auto">
              <div className="text-4xl mb-3">🏡</div>
              <h2 className="font-fraunces text-2xl font-medium mb-2">{t("Share your books with friends too")}</h2>
              <p className="text-muted-foreground text-sm mb-5 max-w-md mx-auto">
                {t("Join Shelf and create your own library. Let friends borrow your books and discover new reads from your network.")}
              </p>
              <Link to="/">
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
                  {t("Join Shelf →")}
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>

      {detailBook && (
        <BookDetailModal
          book={detailBook}
          onBorrow={(b) => { setDetailBook(null); setCheckoutBook(b); }}
          onJoinWaitlist={(b) => { setDetailBook(null); setWaitlistBook(b); }}
          onClose={() => setDetailBook(null)}
        />
      )}

      {waitlistBook && (
        <JoinWaitlistModal
          book={waitlistBook}
          onClose={() => setWaitlistBook(null)}
        />
      )}

      {checkoutBook && (
        <CheckoutModal
          book={checkoutBook}
          isOwner={false}
          onUpdated={handleBookUpdated}
          onClose={() => setCheckoutBook(null)}
        />
      )}
    </div>
  );
}