import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Settings, BookOpen, User, Users, Sparkles, ShieldCheck, Bell } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import BookCard from "../components/BookCard";
import AddBookModal from "../components/AddBookModal";
import LibrarySetupModal from "../components/LibrarySetupModal";
import CheckoutModal from "../components/CheckoutModal";
import FriendsFeed from "../components/FriendsFeed";
import LentBooksList from "../components/LentBooksList";
import NotificationsList from "../components/NotificationsList";
import LibrarySelector from "../components/LibrarySelector";

export default function Dashboard() {
  const { user: currentUser, isAuthenticated, isLoadingAuth } = useAuth();

  const [libraries, setLibraries] = useState([]);
  const [selectedLibraryId, setSelectedLibraryId] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [activeTab, setActiveTab] = useState("my-library");

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!isAuthenticated) {
      base44.auth.redirectToLogin(window.location.href);
      return;
    }
    if (currentUser?.email) loadLibraries();
  }, [currentUser?.email, isLoadingAuth, isAuthenticated]);

  const [totalLentBooks, setTotalLentBooks] = useState(0);

  const loadLibraries = async () => {
    setLoading(true);
    const libs = await base44.entities.Library.filter({ owner_email: currentUser.email });
    setLibraries(libs);
    if (libs.length > 0) {
      setSelectedLibraryId(libs[0].id);
      const bks = await base44.entities.Book.filter({ library_id: libs[0].id });
      setBooks(bks);
      // Calculate total lent books across all libraries
      const allBooks = await base44.entities.Book.list();
      const lentCount = allBooks.filter(b => libs.some(l => l.id === b.library_id) && b.status === "checked_out").length;
      setTotalLentBooks(lentCount);
    }
    setLoading(false);
  };

  const handleLibraryChange = async (libraryId) => {
    setSelectedLibraryId(libraryId);
    const bks = await base44.entities.Book.filter({ library_id: libraryId });
    setBooks(bks);
    // Recalculate total lent books
    const allBooks = await base44.entities.Book.list();
    const lentCount = allBooks.filter(b => libraries.some(l => l.id === b.library_id) && b.status === "checked_out").length;
    setTotalLentBooks(lentCount);
  };

  const handleLibrarySaved = (lib) => {
    setLibraries((prev) => [...prev, lib]);
    setSelectedLibraryId(lib.id);
    setShowSetup(false);
    loadLibraries();
  };

  const handleBookAdded = (book) => {
    setBooks((prev) => [...prev, book]);
    setShowAddBook(false);
  };

  const handleDeleteLibrary = async (libraryId) => {
    if (!confirm("Delete this location? Books in this location will also be deleted.")) return;
    await base44.entities.Library.delete(libraryId);
    const remainingLibs = libraries.filter((l) => l.id !== libraryId);
    setLibraries(remainingLibs);
    if (remainingLibs.length > 0) {
      setSelectedLibraryId(remainingLibs[0].id);
      const bks = await base44.entities.Book.filter({ library_id: remainingLibs[0].id });
      setBooks(bks);
    } else {
      setSelectedLibraryId(null);
      setBooks([]);
    }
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
            {currentUser?.role === "admin" && (
              <Link to="/admin">
                <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Admin</span>
                </Button>
              </Link>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground relative"
              onClick={() => setActiveTab("notifications")}
            >
              <Bell className="w-4 h-4" />
              {totalLentBooks > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-primary text-primary-foreground text-[10px] font-medium rounded-full flex items-center justify-center">
                  {totalLentBooks}
                </span>
              )}
            </Button>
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
        {/* Welcome */}
        <div className="mb-8">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-1">
            Welcome back, {currentUser?.full_name?.split(" ")[0] || "there"} 👋
          </h1>
          <p className="text-muted-foreground text-sm">Browse books from your friends' shelves.</p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border mb-6">
          {[
            { key: "my-library", label: "My Library" },
            { key: "lent-books", label: "Lent Books", count: books.filter(b => b.status === "checked_out").length },
            { key: "browse", label: "Browse Books" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px flex items-center gap-1.5 ${
                activeTab === tab.key
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && tab.count > 0 && (
                <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">{tab.count}</span>
              )}
            </button>
          ))}
        </div>

        {/* Lent Books tab */}
        {activeTab === "lent-books" && selectedLibraryId && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-fraunces text-xl font-medium mb-1">Books You've Lent</h2>
                <p className="text-muted-foreground text-sm">Track and manage books currently with borrowers.</p>
              </div>
            </div>
            <LentBooksList 
              books={books.filter(b => b.status === "checked_out")}
              onUpdated={handleBookUpdated}
            />
          </div>
        )}

        {/* Notifications tab */}
        {activeTab === "notifications" && (
          <div className="space-y-4">
            <div>
              <h2 className="font-fraunces text-xl font-medium mb-1">Notifications</h2>
              <p className="text-muted-foreground text-sm">Recent borrowing activity from all your libraries.</p>
            </div>
            {libraries.map((lib) => (
              <div key={lib.id} className="space-y-3">
                <h3 className="font-medium text-sm text-muted-foreground">{lib.name}</h3>
                <NotificationsList userEmail={currentUser.email} libraryId={lib.id} />
              </div>
            ))}
          </div>
        )}

        {/* Browse tab */}
        {activeTab === "browse" && (
          <FriendsFeed />
        )}

        {/* My Library tab */}
        {activeTab === "my-library" && (
          <>
            {libraries.length === 0 ? (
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
                  <div className="flex items-center gap-3">
                    <LibrarySelector
                      libraries={libraries}
                      selectedLibrary={selectedLibraryId}
                      onSelect={handleLibraryChange}
                      onAddNew={() => setShowSetup(true)}
                      onDelete={handleDeleteLibrary}
                    />
                    <div>
                      <h2 className="font-fraunces text-xl font-medium">
                        {libraries.find(l => l.id === selectedLibraryId)?.name}
                      </h2>
                      {libraries.find(l => l.id === selectedLibraryId)?.address && (
                        <p className="text-muted-foreground text-sm mt-0.5">
                          {libraries.find(l => l.id === selectedLibraryId)?.address}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowSetup(true)} className="gap-1">
                      <Settings className="w-3.5 h-3.5" /> Edit
                    </Button>
                    <Link to={`/shelf/${currentUser?.username}/${libraries.find(l => l.id === selectedLibraryId)?.slug}`} target="_blank">
                      <Button variant="outline" size="sm" className="gap-1">
                        <BookOpen className="w-3.5 h-3.5" /> Public View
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
                        onLend={() => setCheckoutBook(book)}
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
          library={libraries.find((l) => l.id === selectedLibraryId)}
          onSaved={handleLibrarySaved}
          onClose={() => setShowSetup(false)}
          ownerEmail={currentUser?.email}
          ownerName={currentUser?.full_name}
          ownerUsername={currentUser?.username}
        />
      )}

      {showAddBook && selectedLibraryId && (
        <AddBookModal
          libraryId={selectedLibraryId}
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