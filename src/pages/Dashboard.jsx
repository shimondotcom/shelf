import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BookOpen, MapPin, Home, Building, Plane, School } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import SiteFooter from "../components/SiteFooter";
import MyShelf from "../components/MyShelf";
import ReadingNow from "../components/ReadingNow";
import AddBookModal from "../components/AddBookModal";
import ShelfScanModal from "../components/ShelfScanModal";
import LibrarySetupModal from "../components/LibrarySetupModal";
import CheckoutModal from "../components/CheckoutModal";
import BrowseHeader from "../components/BrowseHeader";
import PhoneHeader from "../components/PhoneHeader";
import FriendsFeed from "../components/FriendsFeed";
import LentBooksList from "../components/LentBooksList";
import BorrowRequestsList from "../components/BorrowRequestsList";
import BorrowedBooksList from "../components/BorrowedBooksList";
import BooksOnTheWay from "../components/BooksOnTheWay";
import PastLoans from "../components/PastLoans";
import EmptyNote from "../components/EmptyNote";
import ShelfTour from "../components/ShelfTour";
import PullToRefresh from "../components/PullToRefresh";
import WhatsAppBanner from "@/components/WhatsAppBanner";
import FriendRequests from "../components/FriendRequests";
import { ShelfInvitation, useSharing } from "../components/SharedShelf";
import ReadingCheckinBanner from "../components/ReadingCheckinBanner";
import InviteFriendsPrompt from "../components/InviteFriendsPrompt";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { countLate, lateText, loadNavBadges, loadRequests, useNavBadges } from "@/lib/navBadges";
import LendingHeading from "@/components/LendingHeading";
import { useOnReturn } from "@/hooks/useOnReturn";
import { warmDashboard, warmShelf } from "@/lib/preload";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { isReadByMe, mayShow, shelfEmails, shelfSections } from "@/lib/sharedShelf";
import { dashboardTab } from "@/lib/navigation";
import { startsOnMap } from "@/lib/firstVisit";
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

  const [libraries, setLibraries] = useRemembered("libraries", []);
  const [libraryBooks, setLibraryBooks] = useRemembered("library-books", {});
  // Only the first time. Later loads update the shelf in place.
  const [loading, setLoading] = useState(!isRemembered("library-books"));
  // Counts changes made here, so a load that started before one doesn't undo it.
  const changes = useRef(0);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showScanShelf, setShowScanShelf] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [editLibrary, setEditLibrary] = useState(null);
  const [checkoutBook, setCheckoutBook] = useState(null);
  const [addBookLibraryId, setAddBookLibraryId] = useState(null);
  // Lent books grouped by location, locations with nothing out dropped.
  const sections = shelfSections(currentUser, libraries, libraryBooks);
  const lentByLibrary = sections
    .map(({ lib, books }) => ({ lib, books: books.filter((b) => b.status === "checked_out") }))
    .filter((entry) => entry.books.length > 0);
  // Where new books go, on a shelf shared with someone too.
  const ownLibraries = sections.filter((s) => s.mine).map((s) => s.lib);
  // What this person can read or is reading: not the ones their partner is.
  const readable = Object.values(libraryBooks).flat().filter((b) => b.status !== "personal" || isReadByMe(currentUser, b));
  const { sharing, act } = useSharing();
  // Goes up when a book comes back, so the history below picks it up.
  const [returnCount, setReturnCount] = useState(0);
  // Goes up when they pick up a book, so it shows among the ones they've borrowed.
  const [pickedUp, setPickedUp] = useState(0);
  const [borrowedCount, setBorrowedCount] = useState(0);
  const badges = useNavBadges();
  const requests = badges.requests || [];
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
      if (startsOnMap(currentUser, search)) {
        navigate("/bookcases", { replace: true });
        return;
      }
      loadLibraries();
      if (activeTab !== "browse") warmShelf();
      maybeShowInvitePrompt();
      // First visit on this device, or opened again with ?tour=1
      if (!localStorage.getItem("shelf_tutorial_seen") || new URLSearchParams(search).has("tour")) {
        setShowTour(true);
      }
    }
  }, [currentUser?.email, currentUser?.shelf_partner, isLoadingAuth, isAuthenticated]);

  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(warmDashboard, 1500);
    return () => clearTimeout(timer);
  }, [loading]);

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

  const loadLibraries = async () => {
    const before = changes.current;
    try {
      const libs = await api.entities.Library.filter({ owner_email: { $in: shelfEmails(currentUser) } });
      const books = await Promise.all(libs.map(async (lib) => (await api.entities.Book.filter({ library_id: lib.id })).filter((b) => mayShow(currentUser, b))));
      if (changes.current !== before) return loadLibraries();
      setLibraries(libs);
      setLibraryBooks(Object.fromEntries(libs.map((lib, i) => [lib.id, books[i]])));
    } catch (e) {
      console.error("Failed to load libraries", e);
    } finally {
      setLoading(false);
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
    changes.current++;
    // Their first book also makes their shelf, which is loaded here.
    if (!libraries.some((l) => l.id === book.library_id)) loadLibraries();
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
    changes.current++;
    loadRequests(currentUser); // lending it here can settle someone's request
    setLibraryBooks((prev) => ({
      ...prev,
      [updated.library_id]: prev[updated.library_id].map((b) => (b.id === updated.id ? updated : b)),
    }));
    setCheckoutBook(null);
  };

  const handleBookDeleted = (id, libraryId) => {
    changes.current++;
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

  // The tour's last button goes straight to the photo step.
  const addFirstBooks = () => {
    handleScanShelf(ownLibraries[0]?.id);
    closeTour("my-library");
  };

  // Lending or getting back a book here can change the Lending tab's number at once.
  useEffect(() => {
    if (isRemembered("library-books")) countLate(Object.values(libraryBooks).flat());
  }, [libraryBooks]);

  useOnReturn(() => { if (currentUser?.email) loadLibraries(); });

  const handleRefresh = async () => {
    await Promise.all([loadLibraries(), loadNavBadges(currentUser)]);
  };

  return (
    <div className="min-h-screen bg-background">
      <PhoneHeader />

      <PullToRefresh onRefresh={handleRefresh}>
      <div className="max-w-[1400px] mx-auto px-4 lg:px-8 py-6">
        <WhatsAppBanner user={currentUser} />
        <FriendRequests className="mb-6" />
        <ShelfInvitation sharing={sharing} act={act} />

        {/* "Still reading?" check-in prompt for books sitting in reading status too long */}
        <ReadingCheckinBanner books={readable} onUpdated={handleBookUpdated} />

        {/* Browse has its own books to load, so it doesn't wait for this. */}
        {loading && activeTab !== "browse" && (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
          </div>
        )}

        {/* Lending: requests, books lent out, and books borrowed, in one place */}
        {!loading && activeTab === "lending" && (
          <div className="space-y-6">
            <h1 className="font-fraunces text-2xl font-medium">{t("Lending")}</h1>

            <section className="space-y-3">
              <LendingHeading needsYou={requests.length} urgent={requests.some((r) => r.status === "pending")}>{t("Borrow requests")}</LendingHeading>
              <BorrowRequestsList user={currentUser} onHandedOver={loadLibraries} />
            </section>

            <section className="space-y-3 border-t border-border pt-6">
              <LendingHeading total={lentByLibrary.reduce((sum, { books }) => sum + books.length, 0)} needsYou={badges.lateLent} urgent label={lateText(badges.lateLent)}>{t("Books you've lent")}</LendingHeading>
              {lentByLibrary.length === 0 ? (
                <EmptyNote icon={BookOpen}>{t("None of your books are out on loan right now.")}</EmptyNote>
              ) : (
                <div className="space-y-6">
                  {lentByLibrary.map(({ lib, books }) => {
                    const Icon = categoryIcons[getCategoryFromName(lib.name)] || MapPin;
                    return (
                      <div key={lib.id} className="space-y-3">
                        {sections.length > 1 && (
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
              <LendingHeading total={borrowedCount} needsYou={badges.lateBorrowed} urgent label={lateText(badges.lateBorrowed)}>{t("Books you've borrowed")}</LendingHeading>
              <BooksOnTheWay email={currentUser.email} onPickedUp={() => { setPickedUp((n) => n + 1); loadNavBadges(currentUser); }} />
              <BorrowedBooksList key={pickedUp} onCount={setBorrowedCount} onReturned={() => { setReturnCount((n) => n + 1); loadNavBadges(currentUser); }} />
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
            <BrowseHeader side="books" className="mb-3 md:mb-4" title={<h1 className="font-fraunces text-xl md:text-2xl font-medium">{t("Books shared with me")}</h1>} />
            <FriendsFeed />
          </div>
        )}

        {!loading && activeTab === "my-library" && libraries.length > 0 && (
          <ReadingNow books={readable} onShelfChanged={loadLibraries} />
        )}
        {!loading && activeTab === "my-library" && (
          <MyShelf
            sections={sections}
            sharing={sharing}
            act={act}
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
          single={ownLibraries.length === 1}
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

      {showAddBook && (
        <AddBookModal
          libraryId={addBookLibraryId}
          onAdded={handleBookAdded}
          onClose={() => {
            setShowAddBook(false);
            setAddBookLibraryId(null);
          }}
        />
      )}

      {showScanShelf && (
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

      {showInvitePrompt && !showTour && !loading && (
        <InviteFriendsPrompt bookCount={inviteBookCount} onClose={handleCloseInvitePrompt} />
      )}

      {showTour && !loading && (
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
