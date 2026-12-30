import { useState, useEffect } from "react";
import { addMonths } from "date-fns";
import { Camera, Loader2, ShieldCheck, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import DateField from "@/components/DateField";
import FriendPicker from "@/components/FriendPicker";
import LoanInvite from "@/components/LoanInvite";
import ShelfScanModal from "@/components/ShelfScanModal";
import { useBookAction } from "@/hooks/useBookAction";
import { locale, rich, t } from "@/i18n";
import { isPlaceholderEmail, personName, shownEmail } from "@/lib/personName";
import { toDateOnly } from "@/lib/loanDates";

const needsShare = (e) => e?.response?.data?.code === "share_first";

export default function CheckoutModal({ book, isOwner, groupId, onUpdated, onClose }) {
  const defaultDueDate = () => toDateOnly(addMonths(new Date(), 1));
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerEmail, setBorrowerEmail] = useState("");
  // Lending to someone who isn't in the list of friends: by phone number, or by email.
  const [friend, setFriend] = useState(null);
  const [by, setBy] = useState("phone");
  const [phone, setPhone] = useState("");
  const [lent, setLent] = useState(null); // { book, invite }, lent by phone: they still have to send the message
  const [dueDate, setDueDate] = useState(book.due_date || defaultDueDate());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [requestSent, setRequestSent] = useState(false);
  // Their second book, with none of their own on Shelf (functions/shared/shareFirst.ts).
  const [shareFirst, setShareFirst] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [friends, setFriends] = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  // null = still checking, true/false once known. Only relevant for non-owner borrow flow.
  const [isLoggedIn, setIsLoggedIn] = useState(null);

  const isCheckedOut = book.status === "checked_out";

  // Optimistic mutation: the parent's list updates instantly via onUpdated, then
  // reconciles with the server record on success and rolls back on failure.
  const bookAction = useBookAction({
    onOptimistic: (optimistic) => onUpdated(optimistic),
    onSettled: (serverBook) => { if (serverBook) onUpdated(serverBook); },
    onRollback: (previous) => onUpdated(previous),
    onError: (err) => !needsShare(err) && setError(err?.response?.data?.error || err?.message || t("Something went wrong. Please try again.")),
  });

  // Pre-fill borrower info from current user when borrowing (non-owner)
  useEffect(() => {
    if (!isOwner && !isCheckedOut) {
      api.auth.me().then((u) => {
        if (u) {
          setIsLoggedIn(true);
          setBorrowerName(u.full_name || "");
          setBorrowerEmail(u.email || "");
        } else {
          setIsLoggedIn(false);
        }
      }).catch(() => setIsLoggedIn(false));
    }
    if (isOwner && !isCheckedOut) {
      loadFriends();
    }
  }, [isOwner, isCheckedOut]);

  const loadFriends = async () => {
    setLoadingFriends(true);
    try {
      const user = await api.auth.me();
      const allConns = await api.entities.Connection.list("-created_date", 200);
      const accepted = allConns.filter(
        (c) => c.status === "accepted" &&
          (c.requester_email === user.email || c.recipient_email === user.email)
      );
      const friendList = accepted.map((c) => ({
        name: c.requester_email === user.email ? c.recipient_name : c.requester_name,
        email: c.requester_email === user.email ? c.recipient_email : c.requester_email,
      }));
      setFriends(friendList);
    } catch (e) {
      console.error("Failed to load friends:", e);
    }
    setLoadingFriends(false);
  };

  const selectFriend = (friend) => {
    setFriend(friend);
    setBorrowerName(shownEmail(friend.name));
    setBorrowerEmail(friend.email || "");
  };

  const someoneElse = () => {
    setFriend(null);
    setBorrowerName("");
    setBorrowerEmail("");
  };

  const byPhone = isOwner && !friend && by === "phone";

  // By phone number, the window stays open: the borrower gets a message from the lender's own WhatsApp.
  const handleLendByPhone = async () => {
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.functions.invoke("lendBook", {
        book_id: book.id, borrower_name: borrowerName.trim(), borrower_phone: phone, due_date: dueDate,
      });
      if (data.invite) setLent(data);
      else onUpdated(data.book);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  // The page behind learns about the loan when the window closes, because that closes it.
  const close = () => (lent ? onUpdated(lent.book) : onClose());

  // Owner checking out to someone
  const handleOwnerCheckout = async () => {
    setSaving(true);
    setError(null);
    try {
      // The lendBook backend (invoked via bookAction) reliably handles the status
      // change, LendingHistory, in-app notifications, confirmation emails and the
      // auto-friend connection — all server-side, so nothing is best-effort here.
      await bookAction.mutateAsync({
        action: "lend",
        book,
        payload: { borrowerName, borrowerEmail, dueDate },
      });
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  // Return book
  const handleReturn = async () => {
    setSaving(true);
    setError(null);
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      // Core status change runs optimistically (UI updates instantly).
      await bookAction.mutateAsync({ action: "return", book });
      // Update lending history record
      const historyRecords = await api.entities.LendingHistory.filter({ book_id: book.id, status: "out" });
      if (historyRecords[0]) {
        const h = historyRecords[0];
        const daysOverdue = book.due_date && todayStr > book.due_date
          ? Math.floor((new Date(todayStr) - new Date(book.due_date)) / (1000 * 60 * 60 * 24))
          : 0;
        await api.entities.LendingHistory.update(h.id, {
          returned_date: todayStr,
          days_overdue: daysOverdue,
          status: daysOverdue > 0 ? "returned_late" : "returned_on_time",
        });
      }
      // In-app notifications for both parties
      await api.functions.invoke("notifyLoanEvent", {
        event: "returned",
        book_id: book.id,
        book_title: book.title,
        borrower_name: book.borrower_name,
        borrower_email: book.borrower_email,
        owner_email: book.owner_email,
        owner_name: book.owner_name,
      }).catch(() => {});
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  // Non-owner borrower — sends a PENDING request the owner must approve.
  const handleRequest = async ({ noBooks = false } = {}) => {
    setSaving(true);
    setError(null);
    try {
      await bookAction.mutateAsync({
        action: "borrow",
        book,
        payload: { borrowerName, borrowerEmail, dueDate, groupId, noBooks },
      });
      setRequestSent(true);
    } catch (e) {
      if (needsShare(e)) setShareFirst(true);
      else setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 sm:py-5 border-b border-border shrink-0">
          <h2 className="font-fraunces text-xl font-medium">
            {isCheckedOut ? t("Return Book") : isOwner ? t("Lend Book") : t("Request to Borrow")}
          </h2>
          <Button variant="ghost" size="icon" onClick={close} className="min-touch"><X className="w-4 h-4" /></Button>
        </div>

        <div className="window-body p-5 space-y-4">
          <div className="flex gap-3 items-center">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
            ) : (
              <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
            )}
            <div>
              <p className="font-medium text-sm leading-snug"><bdi>{book.title}</bdi></p>
              {book.author && <p className="text-xs text-muted-foreground"><bdi>{book.author}</bdi></p>}
            </div>
          </div>

          {lent ? (
            <LoanInvite invite={lent.invite} name={borrowerName.trim()} />
          ) : requestSent ? (
            <div className="text-center py-4">
              <div className="text-3xl mb-2">📨</div>
              <p className="font-medium text-sm mb-1">{t("Request sent!")}</p>
              <p className="text-xs text-muted-foreground">
                {t("{ownerName} will be notified and can approve your request. You'll hear back once they respond.", { ownerName: book.owner_name || book.ownerName || t("The owner") })}
              </p>
            </div>
          ) : shareFirst ? (
            <div className="text-center py-2">
              <div className="text-3xl mb-2">📚</div>
              <p className="font-medium text-base mb-1">{t("Your turn to share")}</p>
              <p className="text-sm text-muted-foreground">
                {t("Take one photo of your shelf. As soon as your books are in, we'll send your request for this one.")}
              </p>
            </div>
          ) : !isOwner && !isCheckedOut && isLoggedIn === false ? (
            <div className="text-center py-2">
              <div className="text-3xl mb-2">🔐</div>
              <p className="font-medium text-sm mb-1">{t("Create an account to borrow")}</p>
              <p className="text-xs text-muted-foreground">
                {t("Borrowing keeps track of due dates and lets your friend know who has their book. Sign up free — it only takes a minute.")}
              </p>
            </div>
          ) : isCheckedOut ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              {rich("Currently with: <0>{borrowerName}</0>", { borrowerName: personName(book.borrower_name, book.borrower_email) }, [<strong />])}
              {book.due_date && <div>{t("Due: {dueDate}", { dueDate: new Date(book.due_date).toLocaleDateString(locale) })}</div>}
            </div>
          ) : (
            <>
              {/* Friend selector for owners */}
              {isOwner && friends.length > 0 && (
                <div className="mb-3">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Select a Friend")}</Label>
                  <FriendPicker
                    friends={friends}
                    selectedEmail={borrowerEmail}
                    onSelect={selectFriend}
                    loading={loadingFriends}
                  />
                </div>
              )}
              
              {friend ? (
                <button type="button" onClick={someoneElse} className="text-sm text-primary font-medium hover:underline min-h-[44px]">
                  {t("Lend to someone else")}
                </button>
              ) : (
              <>
              <div>
                <Label htmlFor="borrower-name" className="text-xs text-muted-foreground mb-1.5 block">
                  {isOwner ? t("Borrower's Name") : t("Your Name")}
                </Label>
                <Input
                  id="borrower-name"
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder={t("Full name")}
                />
              </div>
              {isOwner && (
                <div role="group" aria-label={t("How to reach them")} className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                  {[["phone", t("Phone number")], ["email", t("Email")]].map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={by === key} onClick={() => { setBy(key); setError(null); }}
                      className={`rounded-lg min-h-[40px] text-sm font-medium transition-colors ${by === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {byPhone ? (
              <div>
                <Label htmlFor="borrower-phone" className="text-xs text-muted-foreground mb-1.5 block">{t("Borrower's phone number")}</Label>
                <Input id="borrower-phone" type="tel" inputMode="tel" autoComplete="off" dir="ltr" value={phone}
                  onChange={(e) => setPhone(e.target.value)} placeholder="+972 54 123 4567" />
                <p className="text-xs text-muted-foreground mt-1.5">
                  {t("Next, you send them a message on WhatsApp. When they confirm, the book is on their Shelf too and you're friends. It works whether or not they already use Shelf.")}
                </p>
              </div>
              ) : (
              <div>
                <Label htmlFor="borrower-email" className="text-xs text-muted-foreground mb-1.5 block">
                  {isOwner ? t("Borrower's Email") : t("Your Email")}
                </Label>
                <Input
                  id="borrower-email"
                  type="email"
                  value={shownEmail(borrowerEmail)}
                  onChange={(e) => setBorrowerEmail(e.target.value)}
                  placeholder={isPlaceholderEmail(borrowerEmail) ? "WhatsApp" : "email@example.com"}
                />
                {isOwner && (
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {t("Not on Shelf yet? They'll get the book details and a link to confirm they received it, plus an invite to create an account.")}
                  </p>
                )}
              </div>
              )}
              </>
              )}
              <div>
                <Label htmlFor="due-date" className="text-xs text-muted-foreground mb-1.5 block">{t("Expected Return Date")}</Label>
                <DateField id="due-date" value={dueDate} onChange={setDueDate} min={toDateOnly(new Date())} optional />
              </div>
              {!isOwner && book.deposit && (
                <p className="flex gap-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-primary" />
                  {t("Someone who doesn't know you will usually ask for a deposit, about {amount}. You save a card after they say yes, and it's charged only if the book never comes back.", { amount: book.deposit })}
                </p>
              )}
            </>
          )}

          {error && (
            <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2 px-5 py-3 sm:py-5 border-t border-border shrink-0">
          {lent || requestSent ? (
            <Button
              variant={lent ? "outline" : "default"}
              onClick={close}
              className="flex-1 min-touch"
            >
              {t("Done")}
            </Button>
          ) : shareFirst ? (
            <div className="flex-1 space-y-1">
              <Button onClick={() => setScanning(true)} disabled={saving} className="w-full min-touch gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Camera className="w-4 h-4" /> {t("Add my books")}</>}
              </Button>
              <Button variant="ghost" onClick={() => handleRequest({ noBooks: true })} disabled={saving} className="w-full min-touch text-muted-foreground">
                {t("I have no books to lend")}
              </Button>
            </div>
          ) : (
          <>
          <Button variant="outline" onClick={onClose} className="flex-1 min-touch">{t("Cancel")}</Button>
          {!isOwner && !isCheckedOut && isLoggedIn === false ? (
            <Button
              onClick={() => api.auth.redirectToLogin(window.location.href)}
              className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {t("Create Account / Sign In")}
            </Button>
          ) : isCheckedOut ? (
            <Button
              onClick={handleReturn}
              disabled={saving}
              className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Mark as Returned")}
            </Button>
          ) : (
            <Button
              onClick={byPhone ? handleLendByPhone : isOwner ? handleOwnerCheckout : () => handleRequest()}
              disabled={saving || !(byPhone ? phone : borrowerEmail).trim()}
              className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isOwner ? t("Lend Book") : t("Send Request")}
            </Button>
          )}
          </>
          )}
        </div>
      </div>
      {scanning && <ShelfScanModal onImported={() => { setScanning(false); handleRequest(); }} onClose={() => setScanning(false)} />}
    </div>
  );
}