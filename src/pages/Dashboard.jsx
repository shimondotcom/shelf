import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Plus, Settings, BookOpen, Printer, User } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import BookCard from "../components/BookCard";
import AddBookModal from "../components/AddBookModal";
import LibrarySetupModal from "../components/LibrarySetupModal";
import CheckoutModal from "../components/CheckoutModal";
import OnboardingChecklist from "../components/OnboardingChecklist";

export default function Dashboard() {
  const { user: currentUser, isAuthenticated, isLoadingAuth } = useAuth();
  const [library, setLibrary] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [showChecklist, setShowChecklist] = useState(true);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!isAuthenticated) {
      base44.auth.redirectToLogin(window.location.href);
      return;
    }
    if (currentUser?.email) loadLibrary();
  }, [currentUser, isLoadingAuth, isAuthenticated]);

  const loadLibrary = async () => {
    setLoading(true);
    const libs = await base44.entities.Library.filter({ owner_email: currentUser.email });
    if (libs.length > 0) {
      setLibrary(libs[0]);
      const bks = await base44.entities.Book.filter({ library_id: libs[0].id });
      setBooks(bks);
    }
    setLoading(false);
  };

  const handleLibrarySaved = (lib) => {
    setLibrary(lib);
    setShowSetup(false);
  };

  const handleBookAdded = (book) => {
    setBooks((prev) => [...prev, book]);
    setShowAddBook(false);
  };

  const handleBookUpdated = (updated) => {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setCheckoutBook(null);
  };

  const handleBookDeleted = (id) => {
    setBooks((prev) => prev.filter((b) => b.id !== id));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const onboardingDismissed = !!localStorage.getItem("shelf_onboarding_dismissed");

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/analytics">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground hidden sm:inline-flex">Network</Button>
            </Link>
            <Link to="/profile">
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{currentUser?.full_name?.split(" ")[0] || "Profile"}</span>
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="font-fraunces text-2xl sm:text-3xl font-medium">
              {library ? library.name : `Welcome, ${currentUser?.full_name?.split(" ")[0] || "there"} 👋`}
            </h1>
            {library?.address && <p className="text-muted-foreground text-sm mt-1">{library.address}</p>}
            {library?.description && <p className="text-muted-foreground text-sm mt-1 max-w-md">{library.description}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {library && (
              <>
                <Button variant="outline" size="sm" onClick={() => setShowSetup(true)} className="gap-1">
                  <Settings className="w-3.5 h-3.5" /> Edit
                </Button>
                <Link to={`/library/${library.id}`} target="_blank">
                  <Button variant="outline" size="sm" className="gap-1">
                    <BookOpen className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Public View</span><span className="sm:hidden">View</span>
                  </Button>
                </Link>
                <Link to="/print-stickers">
                  <Button variant="outline" size="sm" className="gap-1">
                    <Printer className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Print Stickers</span><span className="sm:hidden">Print</span>
                  </Button>
                </Link>
              </>
            )}
            <Button
              onClick={() => library ? setShowAddBook(true) : setShowSetup(true)}
              size="sm"
              className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              {library ? "Add Book" : "Create Library"}
            </Button>
          </div>
        </div>

        {/* Onboarding checklist */}
        {!onboardingDismissed && showChecklist && (
          <OnboardingChecklist
            library={library}
            books={books}
            onAddBook={() => library ? setShowAddBook(true) : setShowSetup(true)}
            onEditLibrary={() => setShowSetup(true)}
            onDismiss={() => {
              localStorage.setItem("shelf_onboarding_dismissed", "1");
              setShowChecklist(false);
            }}
          />
        )}

        {/* Stats (only if library exists) */}
        {library && (
          <div className="grid grid-cols-3 gap-4 mb-8">
            {[
              { label: "Total Books", value: books.length },
              { label: "Available", value: books.filter(b => b.status === "available").length },
              { label: "Checked Out", value: books.filter(b => b.status === "checked_out").length },
            ].map((s) => (
              <div key={s.label} className="bg-card border border-border rounded-xl p-4 text-center">
                <div className="font-fraunces text-2xl font-medium text-primary">{s.value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Books grid */}
        {library && (
          books.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-border rounded-xl">
              <div className="text-4xl mb-3">📖</div>
              <p className="text-muted-foreground mb-4">No books yet. Add your first book!</p>
              <Button onClick={() => setShowAddBook(true)} variant="outline" className="gap-2">
                <Plus className="w-4 h-4" /> Add Book
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {books.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  isOwner={true}
                  onCheckout={() => setCheckoutBook(book)}
                  onDeleted={() => handleBookDeleted(book.id)}
                  onUpdated={handleBookUpdated}
                />
              ))}
            </div>
          )
        )}
      </div>

      {showSetup && (
        <LibrarySetupModal
          library={library}
          onSaved={handleLibrarySaved}
          onClose={() => setShowSetup(false)}
          ownerEmail={currentUser?.email}
          ownerName={currentUser?.full_name}
        />
      )}

      {showAddBook && library && (
        <AddBookModal
          libraryId={library.id}
          onAdded={handleBookAdded}
          onClose={() => setShowAddBook(false)}
        />
      )}

      {checkoutBook && (
        <CheckoutModal
          book={checkoutBook}
          isOwner={true}
          onUpdated={handleBookUpdated}
          onClose={() => setCheckoutBook(null)}
        />
      )}
    </div>
  );
}