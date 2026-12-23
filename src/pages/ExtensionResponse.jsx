import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { useParams, Link } from "react-router-dom";
import { CheckCircle, XCircle, Loader2, ArrowLeft, Users } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import LanguageToggle from "@/components/LanguageToggle";
import { t } from "@/i18n";

export default function ExtensionResponse() {
  const { extensionId, action } = useParams();
  const [processing, setProcessing] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!extensionId || !action) return;
    
    const handleResponse = async () => {
      try {
        const token = new URLSearchParams(window.location.search).get("t");
        const response = await api.functions.invoke("handleExtensionRequest", {
          action,
          extensionRequestId: extensionId,
          token,
        });
        setResult(response.data);
      } catch (err) {
        console.error("Failed to process extension:", err);
        setError(err?.response?.data?.error || err.message || t("Something went wrong. Please try again."));
      } finally {
        setProcessing(false);
      }
    };

    handleResponse();
  }, [extensionId, action]);

  if (processing) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">{t("Processing your response...")}</p>
        </div>
      </div>
    );
  }

  const isApproved = result?.status === "approved";
  const isRejected = result?.status === "rejected";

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

      <div className="max-w-2xl mx-auto px-4 py-20">
        <div className="text-center">
          {isApproved && (
            <>
              <CheckCircle className="w-16 h-16 mx-auto mb-6 text-green-600" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-green-600">{t("Extension Approved!")}</h1>
              <p className="text-muted-foreground text-lg mb-8">
                {t("The due date has been updated successfully. The borrower has been notified.")}
              </p>
            </>
          )}
          
          {isRejected && (
            <>
              <XCircle className="w-16 h-16 mx-auto mb-6 text-red-600" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-red-600">{t("Extension Declined")}</h1>
              <p className="text-muted-foreground text-lg mb-8">
                {t("The extension request has been declined. The borrower has been notified.")}
              </p>
            </>
          )}

          {result?.status === "waitlist_blocked" && (
            <>
              <Users className="w-16 h-16 mx-auto mb-6 text-amber-500" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-amber-600">{t("Someone's waiting for this book")}</h1>
              <p className="text-muted-foreground text-lg mb-8">
                {t("{value} One-click approval is paused so the next person gets their turn — head to your dashboard to decide whether to grant the extension anyway or hand off the book.", { value: result.waitlist_count > 1
                  ? t("{waitlistCount} people are on the waitlist behind this borrower.", { waitlistCount: result.waitlist_count })
                  : t("Someone is already on the waitlist for this book.") })}
              </p>
              <Link to="/dashboard?tab=borrowed-books">
                <Button className="bg-primary text-primary-foreground hover:bg-primary/90 mb-4">
                  {t("Go to Dashboard")}
                </Button>
              </Link>
            </>
          )}

          {error && (
            <>
              <XCircle className="w-16 h-16 mx-auto mb-6 text-red-600" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-red-600">{t("Error")}</h1>
              <p className="text-muted-foreground text-lg mb-8">{error}</p>
            </>
          )}

          {result?.status !== "waitlist_blocked" && (
            <Link to="/dashboard">
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                {t("Go to Dashboard")}
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}