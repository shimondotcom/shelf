import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { CheckCircle2, Loader2, AlertCircle, BookOpen, MessageCircle } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { parseDueDate } from "@/lib/loanDates";
import LanguageToggle from "@/components/LanguageToggle";
import { locale, t } from "@/i18n";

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
        const res = await api.functions.invoke("getGuestLoan", { token });
        const l = res?.data?.loan;
        if (!l) {
          setError(res?.data?.error || t("This confirmation link is not valid."));
        } else {
          setLoan(l);
          setConfirmed(!!l.recipient_confirmed_at);
        }
      } catch (e) {
        setError(e?.response?.data?.error || t("This confirmation link is not valid."));
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const handleConfirm = async () => {
    setConfirming(true);
    setError(null);
    try {
      await api.functions.invoke("confirmGuestLoan", { token });
      setConfirmed(true);
    } catch (e) {
      setError(e?.response?.data?.error || t("Something went wrong. Please try again."));
    } finally {
      setConfirming(false);
    }
  };

  const dueText = loan?.due_date
    ? parseDueDate(loan.due_date).toLocaleDateString(locale || "en-US", { month: "long", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="font-playfair text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-5 py-16">
        {loading ? (
          <div className="text-center">
            <Loader2 className="w-7 h-7 animate-spin mx-auto mb-4 text-primary" />
            <p className="text-muted-foreground">{t("Loading your book...")}</p>
          </div>
        ) : error && !loan ? (
          <div className="text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-5 text-muted-foreground/60" />
            <h1 className="font-playfair text-2xl mb-3">{t("We couldn't open this link")}</h1>
            <p className="text-muted-foreground mb-8">{error}</p>
            <Link to="/" className="text-primary font-medium underline underline-offset-4">
              {t("Go to Shelf")}
            </Link>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-3xl p-8 sm:p-10">
            {confirmed ? (
              <div className="text-center mb-8">
                <CheckCircle2 className="w-14 h-14 mx-auto mb-5 text-green-600" />
                <h1 className="font-playfair text-3xl mb-3">{t("Thanks for confirming")}</h1>
                <p className="text-muted-foreground">
                  {t("{ownerName} knows the book reached you.", { ownerName: loan.owner_name || t("Your lender") })}
                </p>
              </div>
            ) : (
              <div className="text-center mb-8">
                <h1 className="font-playfair text-3xl mb-3">
                  {t("Did you receive this book?")}
                </h1>
                <p className="text-muted-foreground">
                  {t("Let {ownerName} know it got to you.", { ownerName: loan.owner_name || t("your lender") })}
                </p>
              </div>
            )}

            <div className="bg-secondary/60 border border-border rounded-2xl p-6 text-center">
              <BookOpen className="w-6 h-6 mx-auto mb-3 text-primary" />
              <p className="font-playfair text-xl leading-snug">{loan.book_title}</p>
              {loan.book_author && (
                <p className="text-sm text-muted-foreground mt-1">{t("by {bookAuthor}", { bookAuthor: loan.book_author })}</p>
              )}
              <div className="text-sm text-muted-foreground mt-4 space-y-1">
                <p>{t("Lent to you by {ownerName}", { ownerName: loan.owner_name || t("a Shelf member") })}</p>
                {dueText && <p>{t("Due back {dueText}", { dueText })}</p>}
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
                {confirming ? <Loader2 className="w-5 h-5 animate-spin" /> : t("Yes, I received it")}
              </Button>
            )}

            <div className="border-t border-border mt-8 pt-6 text-center">
              <p className="font-medium mb-1">{t("Want to keep track of it?")}</p>
              {loan.whatsapp_url && (
                <>
                  <p className="text-sm text-muted-foreground mb-4">
                    {t("Open WhatsApp and press send. The book goes on your Shelf there, and you and {ownerName} are connected as friends.", { ownerName: loan.owner_name || t("your lender") })}
                  </p>
                  <Button asChild className="gap-2 mb-6">
                    <a href={loan.whatsapp_url} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Continue with WhatsApp")}</a>
                  </Button>
                </>
              )}
              <p className="text-sm text-muted-foreground mb-4">
                {t("Create an account with this email address and the book appears on your own shelf, with due-date reminders.")}
              </p>
              <Button
                variant="outline"
                onClick={() => api.auth.redirectToLogin("/welcome")}
                className="border-primary text-primary hover:bg-primary/5"
              >
                {t("Create your account")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}