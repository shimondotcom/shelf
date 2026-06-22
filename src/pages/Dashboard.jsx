import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Settings, BookOpen, Printer, User, Search, Users, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import BookCard from "../components/BookCard";
import AddBookModal from "../components/AddBookModal";
import LibrarySetupModal from "../components/LibrarySetupModal";
import CheckoutModal from "../components/CheckoutModal";
import RecentlyAddedBooks from "../components/RecentlyAddedBooks";
import AddressAutocomplete from "../components/AddressAutocomplete";

export default function Dashboard() {
  const { user: currentUser, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  const [library, setLibrary] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [address, setAddress] = useState("");
  const [activeTab, setActiveTab] = useState("browse"); // "browse" | "my-library"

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
    loadLibrary();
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

  const handleSearch = (e) => {
    e.preventDefault();
    if (address.trim()) navigate(`/search?address=${encodeURIComponent(address.trim())}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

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
            <Link to="/friends">
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hidden sm:inline-flex">
                <Users className="w-3.5 h-3.5" /> Friends
              </Button>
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
        {/* Welcome + search */}
        <div className="mb-8">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-1">
            Welcome back, {currentUser?.full_name?.split(" ")[0] || "there"} 👋
          </h1>
          <p className="text-muted-foreground text-sm mb-5">Find books to borrow from your friends.</p>

          <form onSubmit={handleSearch} className="flex gap-2 max-w-xl">
            <div className="flex-1">
              <AddressAutocomplete
                value={address}
                onChange={setAddress}
                onSelect={(val) => navigate(`/search?address=${encodeURIComponent(val)}`)}
                placeholder="Search by address or neighborhood…"
                className="h-10"
              />
            </div>
            <Button type="submit" className="h-10 px-4 bg-primary text-primary-foreground hover:bg-primary/90">
              <Search className="w-4 h-4" />
            </Button>
          </form>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border mb-6">
          {[
            { key: "browse", label: "Browse Books" },
            { key: "my-library", label: library ? "My Library" : "Share My Books" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
                activeTab === tab.key
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Browse tab */}
        {activeTab === "browse" && (
          <RecentlyAddedBooks />
        )}

        {/* My Library tab */}
        {activeTab === "my-library" && (
          <>
            {!library ? (
              <div className="text-center py-20 border border-dashed border-border rounded-2xl">
                <div className="text-5xl mb-4">🏡</div>
                <h2 className="font-fraunces text-2xl mb-2">Share your books with friends</h2>
                <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
                  Create a library to lend your books to friends. It's free and takes about a minute.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <Link to="/onboarding">
                    <Button className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
                      <Sparkles className="w-4 h-4" /> Get Started (guided)
                    </Button>
                  </Link>
                  <Button variant="outline" onClick={() => setShowSetup(true)} className="gap-2">
                    <Plus className="w-4 h-4" /> Quick Setup
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* Library header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-fraunces text-xl font-medium">{library.name}</h2>
                    {library.address && <p className="text-muted-foreground text-sm mt-0.5">{library.address}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowSetup(true)} className="gap-1">
                      <Settings className="w-3.5 h-3.5" /> Edit
                    </Button>
                    <Link to={`/library/${library.id}`} target="_blank">
                      <Button variant="outline" size="sm" className="gap-1">
                        <BookOpen className="w-3.5 h-3.5" /> Public View
                      </Button>
                    </Link>
                    <Link to="/print-stickers">
                      <Button variant="outline" size="sm" className="gap-1">
                        <Printer className="w-3.5 h-3.5" /> Print Stickers
                      </Button>
                    </Link>
                    <Button onClick={() => setShowAddBook(true)} size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1">
                      <Plus className="w-3.5 h-3.5" /> Add Book
                    </Button>
                  </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  {[
                    { label: "Total", value: books.length },
                    { label: "Available", value: books.filter(b => b.status === "available").length },
                    { label: "Out", value: books.filter(b => b.status === "checked_out").length },
                  ].map((s) => (
                    <div key={s.label} className="bg-card border border-border rounded-xl p-4 text-center">
                      <div className="font-fraunces text-2xl font-medium text-primary">{s.value}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Books */}
                {books.length === 0 ? (
                  <div className="text-center py-14 border border-dashed border-border rounded-xl">
                    <div className="text-4xl mb-3">📖</div>
                    <p className="text-muted-foreground mb-4">No books yet. Add your first!</p>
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
                )}
              </>
            )}
          </>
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