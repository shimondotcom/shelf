import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, User, ShieldCheck, Bell, MapPin, Home, Building, Plane, School, Share2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import SiteFooter from "../components/SiteFooter";
import MyShelf from "../components/MyShelf";
import AddBookModal from "../components/AddBookModal";
import ShelfScanModal from "../components/ShelfScanModal";
import LibrarySetupModal from "../components/LibrarySetupModal";
import CheckoutModal from "../components/CheckoutModal";
import FriendsFeed from "../components/FriendsFeed";
import LentBooksList from "../components/LentBooksList";
import BorrowRequestsList from "../components/BorrowRequestsList";
import BorrowedBooksList from "../components/BorrowedBooksList";
import PastLoans from "../components/PastLoans";
import EmptyNote from "../components/EmptyNote";
import NotificationsPopover from "../components/NotificationsPopover";
import ShelfTour from "../components/ShelfTour";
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
  const navigate = useNavigate();
  const { search } = useLocation();
  const activeTab = dashboardTab(search);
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
  const [showTour, setShowTour] = useState(false);
  const [showInvitePrompt, setShowInvitePrompt] = useState(false);
  const [inviteBookCount, setInviteBookCount] = useState(0);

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
      // First visit on this device, or opened again with ?tour=1
      if (!localStorage.getItem("shelf_tutorial_seen") || new URLSearchParams(search).has("tour")) {
        setShowTour(true);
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

  const closeTour = (tab = activeTab) => {
    localStorage.setItem("shelf_tutorial_seen", "true");
    setShowTour(false);
    navigate(`/dashboard?tab=${tab}`, { replace: true });
  };

  // The tour's last button goes straight to the photo step. New people have no shelf yet,
  // so make the same one the setup form suggests; its settings can be changed later.
  const addFirstBooks = async () => {
    let lib = libraries[0];
    try {
      if (!lib) {
        lib = await api.entities.Library.create({
          name: t("Home"),
          category: "home",
          slug: "home",
          visibility: "friends_only",
          is_public: false,
          owner_email: currentUser.email,
          owner_name: currentUser.full_name,
          owner_username: currentUser.username || null,
        });
        setLibraries([lib]);
        setLibraryBooks({ [lib.id]: [] });
      }
      handleScanShelf(lib.id);
    } catch (e) {
      console.error("Could not create the first shelf", e);
      setShowSetup(true);
    }
    closeTour("my-library");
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
      <div className="max-w-[1400px] mx-auto px-4 lg:px-8 py-6">
        {/* Welcome: only when browsing on a phone, so elsewhere the page starts near the top */}
        {activeTab === "browse" && <div className="md:hidden mb-8">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-1">
            {t("Welcome back, {fullName} 👋", { fullName: currentUser?.full_name?.split(" ")[0] || t("there") })}
          </h1>
          <p className="text-muted-foreground text-sm">{t("Manage your libraries and browse books shared by your friends and groups.")}</p>
        </div>}

        <WhatsAppBanner user={currentUser} />

        {/* "Still reading?" check-in prompt for books sitting in reading status too long */}
        <ReadingCheckinBanner books={Object.values(libraryBooks).flat()} onUpdated={handleBookUpdated} />

        {/* Lending tab — requests, books lent out, and books borrowed, in one place */}
        {activeTab === "lending" && (
          <div className="space-y-6">
            <section className="space-y-3">
              <h2 className="font-fraunces text-xl font-medium">{t("Borrow requests")}</h2>
              <BorrowRequestsList
                ownerEmail={currentUser.email}
                pendingCount={badges.lending}
                onChange={(count) => { setNavBadge("lending", count); loadLibraries({ silent: true }); }}
              />
            </section>

            <section className="space-y-3 border-t border-border pt-6">
              <h2 className="font-fraunces text-xl font-medium">{t("Books you've lent")}</h2>
              {lentByLibrary.length === 0 ? (
                <EmptyNote icon={BookOpen}>{t("None of your books are out on loan right now.")}</EmptyNote>
              ) : (
                <div className="space-y-6">
                  {lentByLibrary.map(({ lib, books }) => {
                    const Icon = categoryIcons[getCategoryFromName(lib.name)] || MapPin;
                    return (
                      <div key={lib.id} className="space-y-3">
                        {libraries.length > 1 && (
                          <div className="flex items-center gap-2">
                            <Icon className="w-4 h-4 text-muted-foreground" />
                            <h3 className="font-medium">{lib.name}</h3>
                          </div>
                        )}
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

            <section className="space-y-3 border-t border-border pt-6">
              <h2 className="font-fraunces text-xl font-medium">{t("Books you've borrowed")}</h2>
              <BorrowedBooksList onReturned={() => setReturnCount((n) => n + 1)} />
            </section>

            <section className="space-y-3 border-t border-border pt-6">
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

        {activeTab === "my-library" && (
          <MyShelf
            libraries={libraries}
            libraryBooks={libraryBooks}
            username={currentUser?.username}
            onAddBook={handleAddBook}
            onScanShelf={handleScanShelf}
            onSetup={(lib) => { setEditLibrary(lib); setShowSetup(true); }}
            onLend={setCheckoutBook}
            onBookUpdated={handleBookUpdated}
            onBookDeleted={handleBookDeleted}
          />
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

      {showInvitePrompt && !showTour && (
        <InviteFriendsPrompt bookCount={inviteBookCount} onClose={handleCloseInvitePrompt} />
      )}

      {showTour && (
        <ShelfTour
          hasBooks={Object.values(libraryBooks).some((books) => books.length > 0)}
          onAddBooks={addFirstBooks}
          onBrowse={() => closeTour("browse")}
          onClose={() => closeTour()}
        />
      )}
    </div>
  );
}
