import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { CheckCircle2, Loader2, AlertCircle, BookOpen } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { parseDueDate } from "@/lib/loanDates";

/**
 * Public page reached from the guest-loan email. The recipient isn't a Shelf
 * member, so the token in the URL is the only credential: it shows the loan
 * details and lets them confirm they received the book — no login required.
 */
export default function GuestLoanResponse() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [loan, setLoan] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await base44.functions.invoke("getGuestLoan", { token });
        const l = res?.data?.loan;
        if (!l) {
          setError(res?.data?.error || "This confirmation link is not valid.");
        } else {
          setLoan(l);
          setConfirmed(!!l.recipient_confirmed_at);
        }
      } catch (e) {
        setError(e?.response?.data?.error || "This confirmation link is not valid.");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const handleConfirm = async () => {
    setConfirming(true);
    setError(null);
    try {
      await base44.functions.invoke("confirmGuestLoan", { token });
      setConfirmed(true);
    } catch (e) {
      setError(e?.response?.data?.error || "Something went wrong. Please try again.");
    } finally {
      setConfirming(false);
    }
  };

  const dueText = loan?.due_date
    ? parseDueDate(loan.due_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="font-playfair text-xl font-semibold text-primary">Shelf</span>
          </Link>
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-5 py-16">
        {loading ? (
          <div className="text-center">
            <Loader2 className="w-7 h-7 animate-spin mx-auto mb-4 text-primary" />
            <p className="text-muted-foreground">Loading your book...</p>
          </div>
        ) : error && !loan ? (
          <div className="text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-5 text-muted-foreground/60" />
            <h1 className="font-playfair text-2xl mb-3">We couldn't open this link</h1>
            <p className="text-muted-foreground mb-8">{error}</p>
            <Link to="/" className="text-primary font-medium underline underline-offset-4">
              Go to Shelf
            </Link>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-3xl p-8 sm:p-10">
            {confirmed ? (
              <div className="text-center mb-8">
                <CheckCircle2 className="w-14 h-14 mx-auto mb-5 text-green-600" />
                <h1 className="font-playfair text-3xl mb-3">Thanks for confirming</h1>
                <p className="text-muted-foreground">
                  {loan.owner_name || "Your lender"} knows the book reached you.
                </p>
              </div>
            ) : (
              <div className="text-center mb-8">
                <h1 className="font-playfair text-3xl mb-3">
                  Did you receive this book?
                </h1>
                <p className="text-muted-foreground">
                  Let {loan.owner_name || "your lender"} know it got to you.
                </p>
              </div>
            )}

            <div className="bg-secondary/60 border border-border rounded-2xl p-6 text-center">
              <BookOpen className="w-6 h-6 mx-auto mb-3 text-primary" />
              <p className="font-playfair text-xl leading-snug">{loan.book_title}</p>
              {loan.book_author && (
                <p className="text-sm text-muted-foreground mt-1">by {loan.book_author}</p>
              )}
              <div className="text-sm text-muted-foreground mt-4 space-y-1">
                <p>Lent to you by {loan.owner_name || "a Shelf member"}</p>
                {dueText && <p>Due back {dueText}</p>}
              </div>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl p-3 mt-6">
                {error}
              </p>
            )}

            {!confirmed && (
              <Button
                onClick={handleConfirm}
                disabled={confirming}
                className="w-full mt-6 py-6 text-base bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {confirming ? <Loader2 className="w-5 h-5 animate-spin" /> : "Yes, I received it"}
              </Button>
            )}

            <div className="border-t border-border mt-8 pt-6 text-center">
              <p className="font-medium mb-1">Want to keep track of it?</p>
              <p className="text-sm text-muted-foreground mb-4">
                Create a free account with this email address and the book appears on your own
                shelf, with due-date reminders.
              </p>
              <Button
                variant="outline"
                onClick={() => base44.auth.redirectToLogin("/welcome")}
                className="border-primary text-primary hover:bg-primary/5"
              >
                Create your free account
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}