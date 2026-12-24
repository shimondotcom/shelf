import { useState } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Mail, CheckCircle2, Loader2 } from "lucide-react";
import LanguageToggle from "@/components/LanguageToggle";
import { rich, t, tn } from "@/i18n";

// Decode a base64 email token — same algorithm as the backend helper so a
// logged-out visitor can see which inbox they're managing before confirming.
function decodeToken(token) {
  try {
    const decoded = atob(decodeURIComponent(token).split(".")[0]);
    return decoded.includes("@") ? decoded : "";
  } catch {
    return "";
  }
}

export default function Unsubscribe() {
  const rawToken = decodeURIComponent(window.location.pathname.split("/unsubscribe/")[1] || "");
  const email = decodeToken(rawToken);

  const [marketing, setMarketing] = useState(true);
  const [removeConnections, setRemoveConnections] = useState(true);
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [result, setResult] = useState(null);

  async function submit() {
    setStatus("loading");
    try {
      const { data } = await api.functions.invoke("manageUnsubscribe", {
        token: rawToken,
        marketing_unsubscribed: marketing,
        all_unsubscribed: false,
        remove_connections: removeConnections,
      });
      setResult(data);
      setStatus("done");
    } catch (e) {
      setStatus("error");
    }
  }

  if (!email) {
    return (
      <Shell>
        <div className="text-center py-10">
          <div className="text-4xl mb-3">😕</div>
          <h1 className="font-fraunces text-xl mb-2">{t("Invalid unsubscribe link")}</h1>
          <p className="text-muted-foreground text-sm">{t("This link doesn't look right. If you keep having trouble, ask your friend to re-share their shelf invitation.")}</p>
          <Link to="/"><Button variant="outline" className="mt-5">{t("Back to Shelf")}</Button></Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="max-w-md mx-auto">
        <div className="flex items-center justify-center mb-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <Mail className="w-5 h-5 text-primary" />
          </div>
        </div>
        <h1 className="font-fraunces text-2xl text-center mb-1">{t("Manage your Shelf emails")}</h1>
        <p className="text-muted-foreground text-sm text-center mb-6">
          {rich("For <0>{email}</0>", { email }, [<span className="font-medium text-foreground" />])}
        </p>

        {status === "done" ? (
          <div className="bg-card border border-border rounded-2xl p-6 text-center">
            <CheckCircle2 className="w-9 h-9 text-green-600 mx-auto mb-3" />
            <h2 className="font-fraunces text-lg mb-1">{t("You're unsubscribed")}</h2>
            <p className="text-sm text-muted-foreground mb-1">{t("No more marketing emails from Shelf for this inbox.")}</p>
            {result?.connections_declined > 0 && (
              <p className="text-sm text-muted-foreground mt-2">
                {tn(result.connections_declined, "We also removed {count} friend who shared shelves with you.", "We also removed {count} friends who shared shelves with you.")}
              </p>
            )}
            {result?.waitlist_cleared > 0 && (
              <p className="text-sm text-muted-foreground">
                {tn(result.waitlist_cleared, "Cleared {count} waitlist entry too.", "Cleared {count} waitlist entries too.")}
              </p>
            )}
            <Link to="/"><Button variant="outline" className="mt-5">{t("Done")}</Button></Link>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-1 w-4 h-4 accent-primary" />
              <div>
                <div className="text-sm font-medium">{t("Unsubscribe from marketing emails")}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{t("Weekly digest, new-book alerts, friend nudges, and shelf invites.")}</div>
              </div>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={removeConnections} onChange={(e) => setRemoveConnections(e.target.checked)} className="mt-1 w-4 h-4 accent-primary" />
              <div>
                <div className="text-sm font-medium">{t("Also remove me as a shared-with friend")}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{t("Declines connections where a friend shared their shelf with you, and clears your waitlist entries.")}</div>
              </div>
            </label>
            <p className="text-xs text-muted-foreground border-t border-border pt-3">
              {t("Note: reminders about books you're actively borrowing will still be sent — they relate to a specific loan. To opt out of those too, just return the book or contact Shelf support.")}
            </p>
            {status === "error" && (
              <p className="text-sm text-red-600">{t("Something went wrong. Please try again.")}</p>
            )}
            <Button onClick={submit} disabled={status === "loading" || (!marketing && !removeConnections)} className="w-full gap-2">
              {status === "loading" && <Loader2 className="w-4 h-4 animate-spin" />}
              {status === "loading" ? t("Updating…") : t("Update my preferences")}
            </Button>
          </div>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="border-b border-border">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center gap-2">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
        </div>
      </nav>
      <main className="flex-1 flex items-center justify-center px-4 py-10">{children}</main>
    </div>
  );
}