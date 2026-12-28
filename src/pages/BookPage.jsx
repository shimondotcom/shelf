import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, User, QrCode, Bell, BookOpen, BookMarked, Users } from "lucide-react";
import { api } from "@/api/client";
import { findBook } from "@/lib/findBook";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import CheckoutModal from "../components/CheckoutModal";
import QRCodeDisplay from "../components/QRCodeDisplay";
import LendingHistoryList from "../components/LendingHistoryList";
import NotifyMeModal from "../components/NotifyMeModal";
import JoinWaitlistModal from "../components/JoinWaitlistModal";
import WaitlistList from "../components/WaitlistList";
import LanguageToggle from "@/components/LanguageToggle";
import { locale, rich, t, tn } from "@/i18n";
import { isOnMyShelf } from "@/lib/sharedShelf";
import { personName } from "@/lib/personName";

export default function BookPage() {
  const { bookId } = useParams();
  const { user, isAuthenticated } = useAuth();
  const [book, setBook] = useState(null);
  const [library, setLibrary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [showNotify, setShowNotify] = useState(false);
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [waitlistCount, setWaitlistCount] = useState(0);

  const isOwner = user?.email && isOnMyShelf(user, library?.owner_email);

  useEffect(() => {
    loadBook();
  }, [bookId]);

  const loadBook = async () => {
    const found = await findBook(bookId);
    if (found.book) {
      setBook(found.book);
      setLibrary(found.library);
      // Load waitlist count
      const waitlist = await api.entities.Waitlist.filter({ book_id: found.book.id });
      setWaitlistCount(waitlist.length);
    }
    setLoading(false);
  };

  const handleWaitlistJoined = () => {
    setWaitlistCount(prev => prev + 1);
  };

  const handleUpdated = (updated) => {
    setBook(updated);
    setShowCheckout(false);
  };

  const togglePersonal = async () => {
    const newStatus = book.status === "personal" ? "available" : "personal";
    await api.entities.Book.update(book.id, { status: newStatus, only_me: false });
    setBook(prev => ({ ...prev, status: newStatus }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!book) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col gap-4">
        <div className="text-5xl">📖</div>
        <p className="text-muted-foreground">{t("Book not found.")}</p>
        <Link to="/"><Button variant="outline">{t("Go Home")}</Button></Link>
      </div>
    );
  }

  const statusColors = {
    available: "bg-green-100 text-green-700",
    checked_out: "bg-amber-100 text-amber-700",
    personal: "bg-slate-100 text-slate-600",
  };

  const statusLabels = {
    available: t("Available"),
    checked_out: t("Checked Out"),
    personal: t("Currently Reading"),
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          {library && (
            <Link to={`/shelf/${library.owner_username}/${library.slug}`}>
              <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {library.name}
              </Button>
            </Link>
          )}
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row gap-6 md:gap-8">
          {/* Cover */}
          <div className="flex-shrink-0 flex sm:flex-col items-start gap-4 sm:gap-0">
            {book.cover_image ? (
              <img
                src={book.cover_image}
                alt={book.title}
                className="w-28 sm:w-40 md:w-48 rounded-lg shadow-md object-cover"
              />
            ) : (
              <div className="w-28 sm:w-40 md:w-48 aspect-[2/3] rounded-lg bg-accent flex items-center justify-center">
                <span className="text-4xl sm:text-5xl">📖</span>
              </div>
            )}
            {/* Owner actions */}
            {isOwner && (
              <div className="mt-0 sm:mt-2 flex sm:flex-col gap-1 w-full">
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1 gap-1 text-xs text-muted-foreground"
                  onClick={() => setShowQR(true)}
                >
                  <QrCode className="w-3 h-3" /> {t("Book QR Code")}
                </Button>
                <Button
                  variant={book.status === "personal" ? "secondary" : "ghost"}
                  size="sm"
                  className="flex-1 gap-1 text-xs"
                  onClick={togglePersonal}
                  disabled={book.status === "checked_out"}
                >
                  {book.status === "personal"
                    ? <><BookMarked className="w-3 h-3" /> {t("Mark Available")}</>
                    : <><BookOpen className="w-3 h-3" /> {t("Currently Reading")}</>
                  }
                </Button>
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1">
            <span className={`inline-block text-xs font-medium px-2.5 py-1 rounded-full mb-3 ${statusColors[book.status] || "bg-muted text-muted-foreground"}`}>
              {statusLabels[book.status] || book.status}
            </span>
            <h1 className="font-fraunces text-2xl sm:text-3xl font-medium leading-tight mb-1"><bdi>{book.title}</bdi></h1>
            {book.author && <p className="text-muted-foreground mb-4">{t("by {author}", { author: book.author })}</p>}
            {book.description && (
              <p className="text-sm text-muted-foreground leading-relaxed mb-6">{book.description}</p>
            )}

            {/* Lending info */}
            {book.status === "checked_out" && (
              <div className="bg-accent/50 border border-border rounded-lg p-4 mb-6 space-y-2 text-sm">
                {book.borrower_name && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <User className="w-3.5 h-3.5" />
                    {rich("Currently with: <0>{borrowerName}</0>", { borrowerName: personName(book.borrower_name) }, [<strong className="text-foreground" />])}
                  </div>
                )}
                {book.due_date && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-3.5 h-3.5" />
                    {rich("Due back: <0>{dueDate}</0>", { dueDate: new Date(book.due_date).toLocaleDateString(locale) }, [<strong className="text-foreground" />])}
                  </div>
                )}
                {waitlistCount > 0 && (
                  <div className="flex items-center gap-2 text-muted-foreground pt-2 border-t border-border mt-2">
                    <Users className="w-3.5 h-3.5" />
                    {tn(waitlistCount, "{count} person waiting", "{count} people waiting")}
                  </div>
                )}
              </div>
            )}

            {book.status === "available" && (
              isAuthenticated ? (
                <Button
                  onClick={() => setShowCheckout(true)}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {t("Request to Borrow")}
                </Button>
              ) : (
                <div className="space-y-2">
                  <Button
                    onClick={() => api.auth.redirectToLogin(window.location.href)}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {t("Sign in to Borrow")}
                  </Button>
                  <p className="text-xs text-muted-foreground">{t("An account is required to request books.")}</p>
                </div>
              )
            )}

            {book.status === "checked_out" && (
              <div className="space-y-3">
                <Button
                  onClick={() => setShowWaitlist(true)}
                  className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  <Users className="w-4 h-4" /> {t("Join Waitlist")}
                  {waitlistCount > 0 && <span className="text-xs bg-primary-foreground/20 px-1.5 py-0.5 rounded-full">{waitlistCount}</span>}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowNotify(true)}
                  className="w-full gap-2"
                >
                  <Bell className="w-4 h-4" /> {t("Notify Me When Available")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showCheckout && (
        <CheckoutModal
          book={book}
          isOwner={false}
          onUpdated={handleUpdated}
          onClose={() => setShowCheckout(false)}
        />
      )}
      {showQR && (
        <QRCodeDisplay bookId={book.id} bookTitle={book.title} onClose={() => setShowQR(false)} />
      )}
      {showNotify && (
        <NotifyMeModal book={book} onClose={() => setShowNotify(false)} />
      )}
      {showWaitlist && (
        <JoinWaitlistModal
          book={book}
          onJoined={handleWaitlistJoined}
          onClose={() => setShowWaitlist(false)}
        />
      )}

      <div className="max-w-3xl mx-auto px-4 pb-12">
        <LendingHistoryList bookId={bookId} />
        {isOwner && book.status === "checked_out" && (
          <WaitlistList
            bookId={book.id}
            bookTitle={book.title}
            libraryId={book.library_id}
          />
        )}
      </div>
    </div>
  );
}