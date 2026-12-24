import { useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectUrl, skipWhatsAppStep, useWhatsAppLink, wantsWhatsAppStep } from "@/lib/whatsappLink";
import { t } from "@/i18n";

// Dashboard: a nudge for people who signed up before the step existed.
export default function WhatsAppBanner({ user }) {
  const [hidden, setHidden] = useState(false);
  const wanted = wantsWhatsAppStep(user) && !hidden;
  const link = useWhatsAppLink();
  if (!wanted || !link?.available || link.status === "linked") return null;

  const dismiss = () => {
    setHidden(true);
    skipWhatsAppStep().catch((e) => console.error("Could not save the choice", e));
  };

  return (
    <div className="mb-6 rounded-xl border border-border bg-card p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center shrink-0">
        <MessageCircle className="w-5 h-5 text-accent-foreground" aria-hidden="true" />
      </div>
      <p className="flex-1 min-w-0 text-sm">{t("Add books by texting photos to Dewey on WhatsApp.")}</p>
      <Button asChild size="sm" className="shrink-0"><Link to={connectUrl("/dashboard")}>{t("Connect")}</Link></Button>
      <button type="button" onClick={dismiss} aria-label={t("Dismiss")} className="shrink-0 p-2 text-muted-foreground hover:text-foreground">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
