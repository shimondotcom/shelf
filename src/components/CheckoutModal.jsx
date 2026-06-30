import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import FriendPicker from "@/components/FriendPicker";
import { useBookAction } from "@/hooks/useBookAction";

export default function CheckoutModal({ book, isOwner, onUpdated, onClose }) {
  const defaultDueDate = () => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split("T")[0];
  };
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerEmail, setBorrowerEmail] = useState("");
  const [dueDate, setDueDate] = useState(book.due_date || defaultDueDate());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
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
    onError: (err) => setError(err?.response?.data?.error || err?.message || "Something went wrong. Please try again."),
  });

  // Pre-fill borrower info from current user when borrowing (non-owner)
  useEffect(() => {
    if (!isOwner && !isCheckedOut) {
      base44.auth.me().then((u) => {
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
      const user = await base44.auth.me();
      const allConns = await base44.entities.Connection.list("-created_date", 200);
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
    setBorrowerName(friend.name || "");
    setBorrowerEmail(friend.email || "");
  };

  // Owner checking out to someone
  const handleOwnerCheckout = async () => {
    setSaving(true);
    setError(null);
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      // Core status change runs optimistically (UI updates instantly).
      await bookAction.mutateAsync({
        action: "lend",
        book,
        payload: { borrowerName, borrowerEmail, dueDate },
      });
      await base44.entities.LendingHistory.create({
        book_id: book.id,
        book_title: book.title,
        library_id: book.library_id,
        borrower_name: borrowerName,
        borrower_email: borrowerEmail,
        checked_out_date: todayStr,
        due_date: dueDate,
        status: "out",
      });
      // Send confirmation emails to both parties
      await base44.functions.invoke("sendLoanConfirmations", {
        book_title: book.title,
        borrower_name: borrowerName,
        borrower_email: borrowerEmail,
        lender_name: book.owner_name || "your friend",
        lender_email: null, // looked up server-side via library_id
        library_id: book.library_id,
        due_date: dueDate,
      }).catch(() => {});
      // In-app notifications for both parties
      await base44.functions.invoke("notifyLoanEvent", {
        event: "lent",
        book_id: book.id,
        book_title: book.title,
        borrower_name: borrowerName,
        borrower_email: borrowerEmail,
        owner_email: book.owner_email,
        owner_name: book.owner_name,
        due_date: dueDate,
      }).catch(() => {});
      // Lending implies trust — auto-add the borrower as a friend (idempotent).
      await base44.functions.invoke("addConnection", {
        recipient_email: borrowerEmail,
      }).catch(() => {});
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Something went wrong. Please try again.");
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
      const historyRecords = await base44.entities.LendingHistory.filter({ book_id: book.id, status: "out" });
      if (historyRecords[0]) {
        const h = historyRecords[0];
        const daysOverdue = book.due_date && todayStr > book.due_date
          ? Math.floor((new Date(todayStr) - new Date(book.due_date)) / (1000 * 60 * 60 * 24))
          : 0;
        await base44.entities.LendingHistory.update(h.id, {
          returned_date: todayStr,
          days_overdue: daysOverdue,
          status: daysOverdue > 0 ? "returned_late" : "returned_on_time",
        });
      }
      // In-app notifications for both parties
      await base44.functions.invoke("notifyLoanEvent", {
        event: "returned",
        book_id: book.id,
        book_title: book.title,
        borrower_name: book.borrower_name,
        borrower_email: book.borrower_email,
        owner_email: book.owner_email,
        owner_name: book.owner_name,
      }).catch(() => {});
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Non-owner borrower requesting
  const handleRequest = async () => {
    setSaving(true);
    setError(null);
    try {
      // Core borrow runs optimistically through the backend function (RLS-safe).
      await bookAction.mutateAsync({
        action: "borrow",
        book,
        payload: { borrowerName, borrowerEmail, dueDate },
      });
      // Send confirmation emails to both parties (best effort)
      await base44.functions.invoke("sendLoanConfirmations", {
        book_title: book.title,
        borrower_name: borrowerName,
        borrower_email: borrowerEmail,
        lender_name: book.owner_name || "your friend",
        lender_email: null,
        library_id: book.library_id,
        due_date: dueDate,
      }).catch(() => {});
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">
            {isCheckedOut ? "Return Book" : isOwner ? "Lend Book" : "Borrow Book"}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="min-touch"><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-3 items-center">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
            ) : (
              <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
            )}
            <div>
              <p className="font-medium text-sm leading-snug">{book.title}</p>
              {book.author && <p className="text-xs text-muted-foreground">{book.author}</p>}
            </div>
          </div>

          {!isOwner && !isCheckedOut && isLoggedIn === false ? (
            <div className="text-center py-2">
              <div className="text-3xl mb-2">🔐</div>
              <p className="font-medium text-sm mb-1">Create an account to borrow</p>
              <p className="text-xs text-muted-foreground">
                Borrowing keeps track of due dates and lets your friend know who has their book. Sign up free — it only takes a minute.
              </p>
            </div>
          ) : isCheckedOut ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              Currently with: <strong>{book.borrower_name || book.borrower_email}</strong>
              {book.due_date && <div>Due: {new Date(book.due_date).toLocaleDateString()}</div>}
            </div>
          ) : (
            <>
              {/* Friend selector for owners */}
              {isOwner && friends.length > 0 && (
                <div className="mb-3">
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Select a Friend</Label>
                  <FriendPicker
                    friends={friends}
                    selectedEmail={borrowerEmail}
                    onSelect={selectFriend}
                    loading={loadingFriends}
                  />
                </div>
              )}
              
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">
                  {isOwner ? "Borrower's Name" : "Your Name"}
                </Label>
                <Input
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">
                  {isOwner ? "Borrower's Email" : "Your Email"}
                </Label>
                <Input
                  type="email"
                  value={borrowerEmail}
                  onChange={(e) => setBorrowerEmail(e.target.value)}
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Expected Return Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                />
              </div>
            </>
          )}

          {error && (
            <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border safe-bottom">
          <Button variant="outline" onClick={onClose} className="flex-1 min-touch">Cancel</Button>
          {!isOwner && !isCheckedOut && isLoggedIn === false ? (
            <Button
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
              className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Create Account / Sign In
            </Button>
          ) : isCheckedOut ? (
            <Button
              onClick={handleReturn}
              disabled={saving}
              className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Mark as Returned"}
            </Button>
          ) : (
            <Button
              onClick={isOwner ? handleOwnerCheckout : handleRequest}
              disabled={saving || !borrowerEmail.trim()}
              className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isOwner ? "Lend Book" : "Borrow Book"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}