import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { useParams, Link } from "react-router-dom";
import { CheckCircle, XCircle, Loader2, ArrowLeft } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import LanguageToggle from "@/components/LanguageToggle";
import { rich, t } from "@/i18n";

export default function MakeAvailable() {
  const { bookId } = useParams();
  const [processing, setProcessing] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!bookId) return;

    const run = async () => {
      try {
        // Make sure the owner is logged in before we attempt the update.
        const authed = await api.auth.isAuthenticated();
        if (!authed) {
          api.auth.redirectToLogin(window.location.href);
          return;
        }
        const response = await api.functions.invoke("markBookAvailable", { bookId });
        setResult(response.data);
      } catch (err) {
        console.error("Failed to mark book available:", err);
        setError(err?.response?.data?.error || err.message);
      } finally {
        setProcessing(false);
      }
    };

    run();
  }, [bookId]);

  if (processing) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">{t("Updating your book...")}</p>
        </div>
      </div>
    );
  }

  const success = result?.success && !error;

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <Link to="/dashboard">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t("Dashboard")}
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        {success ? (
          <>
            <CheckCircle className="w-16 h-16 mx-auto mb-6 text-green-600" />
            <h1 className="font-fraunces text-3xl font-medium mb-4 text-green-600">
              {result.alreadyAvailable ? t("Already Available") : t("Now Available!")}
            </h1>
            <p className="text-muted-foreground text-lg mb-8">
              {result.title ? (
                rich(
                  result.alreadyAvailable
                    ? "<0>\"{title}\"</0> was already available for your friends to borrow."
                    : "<0>\"{title}\"</0> is now available for your friends to borrow.",
                  { title: result.title },
                  [<strong />],
                )
              ) : (
                t("Your book is now available to borrow.")
              )}
            </p>
          </>
        ) : (
          <>
            <XCircle className="w-16 h-16 mx-auto mb-6 text-red-600" />
            <h1 className="font-fraunces text-3xl font-medium mb-4 text-red-600">{t("Something went wrong")}</h1>
            <p className="text-muted-foreground text-lg mb-8">{error || t("We couldn't update this book.")}</p>
          </>
        )}

        <Link to="/dashboard">
          <Button className="bg-primary text-primary-foreground hover:bg-primary/90">{t("Go to Dashboard")}</Button>
        </Link>
      </div>
    </div>
  );
}