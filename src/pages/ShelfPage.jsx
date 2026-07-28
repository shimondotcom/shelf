import { useState, useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import CheckoutModal from "../components/CheckoutModal";
import BookDetailModal from "../components/BookDetailModal";
import JoinWaitlistModal from "../components/JoinWaitlistModal";
import Shelf3DCanvas from "@/components/shelf3d/Shelf3DCanvas";
import Shelf3DOverlay from "@/components/shelf3d/Shelf3DOverlay";

export default function ShelfPage() {
  const { username, locationSlug } = useParams();
  const [library, setLibrary] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [detailBook, setDetailBook] = useState(null);
  const [waitlistBook, setWaitlistBook] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(null);
  const [selectedBook3D, setSelectedBook3D] = useState(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const checkAuth = async () => {
      const authenticated = await base44.auth.isAuthenticated();
      setIsAuthenticated(authenticated);
    };
    checkAuth();
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      // Resolve the public shelf via a backend function so visitors can see it
      // regardless of RLS / library visibility settings.
      const res = await base44.functions.invoke("getPublicShelf", { username, locationSlug });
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
        <p className="text-muted-foreground">Shelf not found.</p>
        <Link to="/"><Button variant="outline">Go Home</Button></Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              <ArrowLeft className="w-4 h-4" /> Back
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-6 md:mb-8">
          <h1 className="font-fraunces text-3xl md:text-4xl font-light mb-1">{library.name}</h1>
          <p className="text-muted-foreground text-sm">Curated by {library.owner_name || library.owner_email}</p>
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
          <span><strong className="text-foreground font-medium">{books.length}</strong> books</span>
          <span><strong className="text-foreground font-medium">{books.filter(b => b.status === "available").length}</strong> available</span>
        </div>

        {books.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-border rounded-xl">
            <div className="text-4xl mb-3">📖</div>
            <p className="text-muted-foreground">No books on this shelf yet.</p>
          </div>
        ) : (
          <div className="relative w-full h-[72vh] min-h-[460px] rounded-xl overflow-hidden border border-border shadow-sm bg-[hsl(var(--background))]">
            <Shelf3DCanvas
              ref={canvasRef}
              books={books}
              selectedBookId={selectedBook3D?.id ?? null}
              onSelectBook={(b) => setSelectedBook3D(b)}
            />
            <Shelf3DOverlay
              books={books}
              selectedBook={selectedBook3D}
              onClose={() => setSelectedBook3D(null)}
              onNav={(cmd) => {
                if (typeof cmd?.dir === "number") canvasRef.current?.scrollBy(cmd.dir);
                else if (typeof cmd?.index === "number") canvasRef.current?.scrollToBook(cmd.index);
              }}
              onBorrow={(b) => { setSelectedBook3D(null); setCheckoutBook(b); }}
              onWaitlist={(b) => { setSelectedBook3D(null); setWaitlistBook(b); }}
              onDetails={(b) => { setSelectedBook3D(null); setDetailBook({ ...b, ownerName: library.owner_name }); }}
            />
          </div>
        )}

        {/* CTA to create own library - only for logged-out users */}
        {isAuthenticated === false && (
          <div className="mt-16 mb-8 text-center">
            <div className="bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 rounded-2xl p-8 max-w-2xl mx-auto">
              <div className="text-4xl mb-3">🏡</div>
              <h2 className="font-fraunces text-2xl font-medium mb-2">Share your books with friends too</h2>
              <p className="text-muted-foreground text-sm mb-5 max-w-md mx-auto">
                Join Shelf and create your own library. Let friends borrow your books and discover new reads from your network.
              </p>
              <Link to="/">
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
                  Join Shelf — It's Free →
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