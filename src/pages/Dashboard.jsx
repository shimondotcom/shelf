import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link, useLocation } from "react-router-dom";
import { Plus, Settings, BookOpen, User, ShieldCheck, Bell, MapPin, Home, Building, Plane, School, Share2, Camera } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import SiteFooter from "../components/SiteFooter";
import BookCard from "../components/BookCard";
import AddBookModal from "../components/AddBookModal";
import ShelfScanModal from "../components/ShelfScanModal";
import LibrarySetupModal from "../components/LibrarySetupModal";
import CheckoutModal from "../components/CheckoutModal";
import FriendsFeed from "../components/FriendsFeed";
import BookFilterBar, { applyBookFilters, getGenres } from "../components/BookFilterBar";
import LentBooksList from "../components/LentBooksList";
import BorrowRequestsList from "../components/BorrowRequestsList";
import BorrowedBooksList from "../components/BorrowedBooksList";
import PastLoans from "../components/PastLoans";
import NotificationsPopover from "../components/NotificationsPopover";
import DashboardTutorial from "../components/DashboardTutorial";
import PullToRefresh from "../components/PullToRefresh";
import { WhatsAppBanner } from "@/components/WhatsAppCard";
import ReadingCheckinBanner from "../components/ReadingCheckinBanner";
import InviteFriendsPrompt from "../components/InviteFriendsPrompt";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { loadNavBadges, setNavBadge, useNavBadges } from "@/lib/navBadges";
import { dashboardTab } from "@/lib/navigation";
import LanguageToggle from "@/components/LanguageToggle";
import { t } from "@/i18n";

const categoryIcons = {
  home: Home,
  office: Building,
  vacation: Plane,
  school: School,
  community: BookOpen,
  other: MapPin,
};

const getCategoryFromName = (name) => {
  const lowerName = (name || "").toLowerCase();
  if (lowerName.includes("home") || lowerName === "בית") return "home";
  if (lowerName.includes("office") || lowerName.includes("work") || lowerName.includes("משרד")) return "office";
  if (lowerName.includes("vacation") || lowerName.includes("holiday") || lowerName.includes("נופש")) return "vacation";
  if (lowerName.includes("school") || lowerName.includes("university") || lowerName.includes("בית ספר") || lowerName.includes("אוניברסיטה")) return "school";
  if (lowerName.includes("community") || lowerName.includes("library") || lowerName.includes("קהילתי") || lowerName.includes("ספרייה")) return "community";
  return "other";
};

export default function Dashboard() {
  const { user: currentUser, isAuthenticated, isLoadingAuth } = useAuth();
  const confirm = useConfirm();
  const activeTab = dashboardTab(useLocation().search);
  const badges = useNavBadges();

  const [libraries, setLibraries] = useState([]);
  const [libraryBooks, setLibraryBooks] = useState({});
  const [loading, setLoading] = useState(true);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showScanShelf, setShowScanShelf] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [editLibrary, setEditLibrary] = useState(null);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [addBookLibraryId, setAddBookLibraryId] = useState(null);
  // Lent books grouped by location, locations with nothing out dropped.
  const lentByLibrary = libraries
    .map((lib) => ({ lib, books: (libraryBooks[lib.id] || []).filter((b) => b.status === "checked_out") }))
    .filter((entry) => entry.books.length > 0);
  // Goes up when a book comes back, so the history below picks it up.
  const [returnCount, setReturnCount] = useState(0);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showInvitePrompt, setShowInvitePrompt] = useState(false);
  const [inviteBookCount, setInviteBookCount] = useState(0);
  const [libQuery, setLibQuery] = useState("");
  const [libGenre, setLibGenre] = useState("all");
  const [libSort, setLibSort] = useState("recent");

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!isAuthenticated) {
      api.auth.redirectToLogin(window.location.href);
      return;
    }
    if (currentUser?.email) {
      autoAcceptPendingConnections();
      loadLibraries();
      maybeShowInvitePrompt();
      // Show tutorial for first-time users
      const hasSeenTutorial = localStorage.getItem("shelf_tutorial_seen");
      if (!hasSeenTutorial) {
        setShowTutorial(true);
      }
    }
  }, [currentUser?.email, isLoadingAuth, isAuthenticated]);

  const maybeShowInvitePrompt = async () => {
    // Nudge users who have invested in their shelf (>1 book) but haven't built
    // their network yet (<3 accepted connections). Show at most once a week.
    try {
      const lastShown = localStorage.getItem("shelf_invite_prompt_shown");
      if (lastShown && Date.now() - Number(lastShown) < 7 * 24 * 60 * 60 * 1000) return;

      const [books, connections] = await Promise.all([
        api.entities.Book.filter({ owner_email: currentUser.email }, "-created_date", 100),
        api.entities.Connection.filter({ status: "accepted" }, "-created_date", 100),
      ]);

      const email = (currentUser.email || "").toLowerCase();
      const friendCount = connections.filter(
        (c) =>
          (c.requester_email || "").toLowerCase() === email ||
          (c.recipient_email || "").toLowerCase() === email
      ).length;

      if (books.length > 1 && friendCount < 3) {
        setInviteBookCount(books.length);
        setShowInvitePrompt(true);
      }
    } catch (e) {
      console.error("Failed to evaluate invite prompt", e);
    }
  };

  const handleCloseInvitePrompt = () => {
    localStorage.setItem("shelf_invite_prompt_shown", String(Date.now()));
    setShowInvitePrompt(false);
  };

  const autoAcceptPendingConnections = async () => {
    // When a new user logs in, auto-accept any pending connections where they are the recipient
    // Use case-insensitive check since emails may have been stored with different casing
    const allPending = await api.entities.Connection.filter({ status: "pending" });
    const pending = allPending.filter(c => (c.recipient_email || "").toLowerCase() === (currentUser.email || "").toLowerCase());
    for (const conn of pending) {
      await api.entities.Connection.update(conn.id, {
        status: "accepted",
        recipient_name: currentUser.full_name || conn.recipient_name,
      });
    }
  };

  const loadLibraries = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const libs = await api.entities.Library.filter({ owner_email: currentUser.email });
      setLibraries(libs);
      
      const booksByLibrary = {};
      
      for (const lib of libs) {
        const books = await api.entities.Book.filter({ library_id: lib.id });
        booksByLibrary[lib.id] = books;
      }
      
      setLibraryBooks(booksByLibrary);
    } catch (e) {
      console.error("Failed to load libraries", e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleLibrarySaved = async (lib) => {
    if (libraries.find(l => l.id === lib.id)) {
      setLibraries((prev) => prev.map((l) => (l.id === lib.id ? lib : l)));
    } else {
      setLibraries((prev) => [...prev, lib]);
      setLibraryBooks((prev) => ({ ...prev, [lib.id]: [] }));
    }
    setShowSetup(false);
    setEditLibrary(null);
    loadLibraries();
  };

  const handleBookAdded = (book) => {
    setLibraryBooks((prev) => ({
      ...prev,
      [book.library_id]: [...(prev[book.library_id] || []), book],
    }));
    setShowAddBook(false);
    setAddBookLibraryId(null);
  };

  const handleDeleteLibrary = async (libraryId) => {
    const ok = await confirm({
      title: t("Delete this location?"),
      description: t("All books stored at this location will also be permanently deleted."),
      confirmText: t("Delete Location"),
    });
    if (!ok) return;
    await api.entities.Library.delete(libraryId);
    const remainingLibs = libraries.filter((l) => l.id !== libraryId);
    setLibraries(remainingLibs);
    const newLibraryBooks = { ...libraryBooks };
    delete newLibraryBooks[libraryId];
    setLibraryBooks(newLibraryBooks);
    loadLibraries();
  };

  const handleBookUpdated = (updated) => {
    setLibraryBooks((prev) => ({
      ...prev,
      [updated.library_id]: prev[updated.library_id].map((b) => (b.id === updated.id ? updated : b)),
    }));
    setCheckoutBook(null);
  };

  const handleBookDeleted = (id, libraryId) => {
    setLibraryBooks((prev) => ({
      ...prev,
      [libraryId]: prev[libraryId].filter((b) => b.id !== id),
    }));
  };

  const handleAddBook = (libraryId) => {
    setAddBookLibraryId(libraryId);
    setShowAddBook(true);
  };

  const handleScanShelf = (libraryId) => {
    setAddBookLibraryId(libraryId);
    setShowScanShelf(true);
  };

  const handleBooksImported = () => {
    setShowScanShelf(false);
    setAddBookLibraryId(null);
    loadLibraries();
  };

  const handleTutorialComplete = () => {
    localStorage.setItem("shelf_tutorial_seen", "true");
    setShowTutorial(false);
  };

  const handleTutorialDismiss = () => {
    localStorage.setItem("shelf_tutorial_seen", "true");
    setShowTutorial(false);
  };

  const handleRefresh = async () => {
    await Promise.all([loadLibraries(), loadNavBadges(currentUser.email)]);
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
      <nav className="md:hidden border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <div className="flex items-center gap-2">
            <Link to="/friends">
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground relative">
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t("Share")}</span>
                {badges.friends === 0 && (
                  <span className="absolute top-0.5 end-0.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-card" />
                )}
              </Button>
            </Link>
            {currentUser?.role === "admin" && (
              <Link to="/admin">
                <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t("Admin")}</span>
                </Button>
              </Link>
            )}
            <NotificationsPopover align="end">
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground relative" aria-label={t("Notifications")}>
                <Bell className="w-4 h-4" />
                {badges.unread > 0 && (
                  <span className="absolute -top-1 -end-1 w-4 h-4 bg-primary text-primary-foreground text-[10px] font-medium rounded-full flex items-center justify-center">
                    {badges.unread}
                  </span>
                )}
              </Button>
            </NotificationsPopover>
            <Link to="/profile">
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{currentUser?.full_name?.split(" ")[0] || t("Profile")}</span>
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      <PullToRefresh onRefresh={handleRefresh}>
      <div className="max-w-[1400px] mx-auto px-4 lg:px-8 py-6 md:py-8">
        {/* Welcome: phones only, so on a computer the books start near the top */}
        <div className="md:hidden mb-8">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-1">
            {t("Welcome back, {fullName} 👋", { fullName: currentUser?.full_name?.split(" ")[0] || t("there") })}
          </h1>
          <p className="text-muted-foreground text-sm">{t("Manage your libraries and browse books shared by your friends and groups.")}</p>
        </div>

        <WhatsAppBanner user={currentUser} />

        {/* "Still reading?" check-in prompt for books sitting in reading status too long */}
        <ReadingCheckinBanner books={Object.values(libraryBooks).flat()} onUpdated={handleBookUpdated} />

        {/* Phones: which section this is. The menus switch between them. */}
        <p className="md:hidden mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          {{ browse: t("Shared with me"), "my-library": t("What I'm sharing"), lending: t("Lending") }[activeTab]}
        </p>
        {/* Lending tab — requests, books lent out, and books borrowed, in one place */}
        {activeTab === "lending" && (
          <div className="space-y-8">
            <section className="space-y-4">
              <div>
                <h2 className="font-fraunces text-xl font-medium mb-1">{t("Borrow requests")}</h2>
                <p className="text-muted-foreground text-sm">{t("Friends asking to borrow your books. Approve to lend, or decline.")}</p>
              </div>
              <BorrowRequestsList
                ownerEmail={currentUser.email}
                pendingCount={badges.lending}
                onChange={(count) => { setNavBadge("lending", count); loadLibraries({ silent: true }); }}
              />
            </section>

            <section className="space-y-4 border-t border-border pt-8">
              <div>
                <h2 className="font-fraunces text-xl font-medium mb-1">{t("Books you've lent")}</h2>
                <p className="text-muted-foreground text-sm">{t("Track and manage books currently with borrowers across all locations.")}</p>
              </div>
              {lentByLibrary.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center border border-dashed border-border rounded-xl px-4 py-8">
                  {t("None of your books are out on loan right now.")}
                </p>
              ) : (
                <div className="space-y-6">
                  {lentByLibrary.map(({ lib, books }) => {
                    const Icon = categoryIcons[getCategoryFromName(lib.name)] || MapPin;
                    return (
                      <div key={lib.id} className="space-y-3">
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4 text-muted-foreground" />
                          <h3 className="font-medium">{lib.name}</h3>
                        </div>
                        <LentBooksList
                          books={books}
                          onUpdated={(book) => { handleBookUpdated(book); setReturnCount((n) => n + 1); }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-4 border-t border-border pt-8">
              <div>
                <h2 className="font-fraunces text-xl font-medium mb-1">{t("Books you've borrowed")}</h2>
                <p className="text-muted-foreground text-sm">{t("Books currently on loan to you from friends' shelves.")}</p>
              </div>
              <BorrowedBooksList onReturned={() => setReturnCount((n) => n + 1)} />
            </section>

            <section className="space-y-4 border-t border-border pt-8">
              <h2 className="font-fraunces text-xl font-medium">{t("Past loans")}</h2>
              <PastLoans refreshKey={returnCount} />
            </section>
          </div>
        )}

        {/* Browse tab */}
        {activeTab === "browse" && (
          <div>
            <h2 className="font-fraunces text-xl md:text-2xl font-medium mb-1">{t("Books shared with me")}</h2>
            <p className="text-muted-foreground text-sm mb-5">
              {t("From your friends' shelves and your lending groups.")}
            </p>
            <FriendsFeed />
          </div>
        )}

        {/* My Libraries tab */}
        {activeTab === "my-library" && (
          <div>
            <h2 className="hidden md:block font-fraunces text-2xl font-medium mb-4">{t("My shelf")}</h2>
            {libraries.length === 0 ? (
              <div className="text-center py-20 border border-dashed border-border rounded-2xl">
                <div className="text-5xl mb-4">🏡</div>
                <h2 className="font-fraunces text-2xl mb-2">{t("Set up your library")}</h2>
                <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
                  {t("Add your books and share them with friends. It only takes a minute.")}
                </p>
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2" onClick={() => setShowSetup(true)}>
                  <Plus className="w-4 h-4" /> {t("Create My Library")}
                </Button>
              </div>
            ) : (
              <div className="space-y-8">
                <BookFilterBar
                  query={libQuery}
                  onQueryChange={setLibQuery}
                  genre={libGenre}
                  onGenreChange={setLibGenre}
                  sort={libSort}
                  onSortChange={setLibSort}
                  genres={getGenres(Object.values(libraryBooks).flat())}
                />
                {libraries.map((lib) => {
                  const books = libraryBooks[lib.id] || [];
                  const visibleBooks = applyBookFilters(books, { query: libQuery, genre: libGenre, sort: libSort });
                  const Icon = categoryIcons[getCategoryFromName(lib.name)] || MapPin;
                  const lentCount = books.filter(b => b.status === "checked_out").length;
                  const availableCount = books.filter(b => b.status === "available").length;

                  return (
                    <div key={lib.id} className="space-y-4">
                      {/* Location Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-card min-w-0">
                            <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                            <span className="font-medium text-sm truncate">{lib.name}</span>
                          </div>
                          {lib.address && (
                            <span className="text-muted-foreground text-sm hidden sm:inline-block truncate">
                              {lib.address}
                            </span>
                          )}
                        </div>
                        {/* On mobile: 2-col grid so all four actions align evenly. On desktop: inline row. */}
                        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:w-auto">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => { setEditLibrary(lib); setShowSetup(true); }} 
                            className="gap-1.5 w-full sm:w-auto"
                           
                          >
                            <Settings className="w-3.5 h-3.5" /> {t("Edit")}
                          </Button>
                          <Link to={libraries.length === 1 || !lib.slug ? `/shelf/${currentUser?.username}` : `/shelf/${currentUser?.username}/${lib.slug}`} target="_blank" className="w-full sm:w-auto">
                            <Button variant="outline" size="sm" className="gap-1.5 w-full sm:w-auto">
                              <BookOpen className="w-3.5 h-3.5" /> {t("Public View")}
                            </Button>
                          </Link>
                          <Button
                            onClick={() => handleScanShelf(lib.id)}
                            size="sm"
                            variant="outline"
                            className="gap-1.5 w-full sm:w-auto"
                          >
                            <Camera className="w-3.5 h-3.5" /> {t("Scan Shelf")}
                          </Button>
                          <Button 
                            onClick={() => handleAddBook(lib.id)} 
                            size="sm" 
                            className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 w-full sm:w-auto"
                          >
                            <Plus className="w-3.5 h-3.5" /> {t("Add Book")}
                          </Button>
                        </div>
                      </div>

                      {/* Stats */}
                      <div className="grid grid-cols-3 gap-3 md:flex md:gap-5">
                        <div className="bg-card border border-border rounded-lg p-3 text-center md:flex md:items-baseline md:gap-1.5 md:bg-transparent md:border-0 md:p-0">
                          <div className="font-fraunces text-lg font-medium text-primary">{books.length}</div>
                          <div className="text-xs text-muted-foreground">{t("Total")}</div>
                        </div>
                        <div className="bg-card border border-border rounded-lg p-3 text-center md:flex md:items-baseline md:gap-1.5 md:bg-transparent md:border-0 md:p-0">
                          <div className="font-fraunces text-lg font-medium text-green-600">{availableCount}</div>
                          <div className="text-xs text-muted-foreground">{t("Available")}</div>
                        </div>
                        <div className="bg-card border border-border rounded-lg p-3 text-center md:flex md:items-baseline md:gap-1.5 md:bg-transparent md:border-0 md:p-0">
                          <div className="font-fraunces text-lg font-medium text-amber-600">{lentCount}</div>
                          <div className="text-xs text-muted-foreground">{t("Out")}</div>
                        </div>
                      </div>

                      {/* Books Grid */}
                      {books.length === 0 ? (
                        <div className="text-center py-10 border border-dashed border-border rounded-xl">
                          <div className="text-3xl mb-2">📖</div>
                          <p className="text-muted-foreground mb-3">{t("No books yet at this location")}</p>
                          <div className="flex justify-center gap-2">
                            <Button onClick={() => handleScanShelf(lib.id)} variant="outline" className="gap-2">
                              <Camera className="w-4 h-4" /> {t("Scan Shelf")}
                            </Button>
                            <Button onClick={() => handleAddBook(lib.id)} variant="outline" className="gap-2">
                              <Plus className="w-4 h-4" /> {t("Add Book")}
                            </Button>
                          </div>
                        </div>
                      ) : visibleBooks.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground text-sm border border-dashed border-border rounded-xl">
                          {t("No books match your filters at this location.")}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 md:gap-4">
                          {visibleBooks.map((book) => (
                            <BookCard
                              key={book.id}
                              book={book}
                              isOwner={true}
                              onCheckout={() => setCheckoutBook(book)}
                              onLend={() => setCheckoutBook(book)}
                              onDeleted={() => handleBookDeleted(book.id, lib.id)}
                              onUpdated={handleBookUpdated}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Most people have a single shelf — adding another location is a secondary action, tucked at the bottom. */}
                <div className="pt-4 flex justify-center border-t border-border">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-2 text-muted-foreground"
                    onClick={() => { setEditLibrary(null); setShowSetup(true); }}
                  >
                    <Plus className="w-4 h-4" /> {t("Add another location")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      </PullToRefresh>

      <SiteFooter width="max-w-[1400px]" />

      {showSetup && (
        <LibrarySetupModal
          library={editLibrary}
          onSaved={handleLibrarySaved}
          onClose={() => {
            setShowSetup(false);
            setEditLibrary(null);
          }}
          ownerEmail={currentUser?.email}
          ownerName={currentUser?.full_name}
          ownerUsername={currentUser?.username}
        />
      )}

      {showAddBook && addBookLibraryId && (
        <AddBookModal
          libraryId={addBookLibraryId}
          onAdded={handleBookAdded}
          onClose={() => {
            setShowAddBook(false);
            setAddBookLibraryId(null);
          }}
        />
      )}

      {showScanShelf && addBookLibraryId && (
        <ShelfScanModal
          libraryId={addBookLibraryId}
          onImported={handleBooksImported}
          onClose={() => {
            setShowScanShelf(false);
            setAddBookLibraryId(null);
          }}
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

      {showInvitePrompt && (
        <InviteFriendsPrompt bookCount={inviteBookCount} onClose={handleCloseInvitePrompt} />
      )}

      {showTutorial && (
        <DashboardTutorial 
          onComplete={handleTutorialComplete}
          onDismiss={handleTutorialDismiss}
          hasLibraries={libraries.length > 0}
        />
      )}
    </div>
  );
}