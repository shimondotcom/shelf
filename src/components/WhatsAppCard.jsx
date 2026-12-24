import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { disconnectWhatsApp, getWhatsAppLink, maskPhone, setAlertChannel, skipWhatsAppStep, wantsWhatsAppStep } from "@/lib/whatsappLink";
import { rich, t } from "@/i18n";

const connectUrl = (next) => `/connect-whatsapp?again=1&next=${encodeURIComponent(next)}`;

function useWhatsAppLink(enabled) {
  const [link, setLink] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    getWhatsAppLink().then(setLink).catch((e) => console.error("Could not load the WhatsApp connection", e));
  }, [enabled]);
  return [link, setLink];
}

// Where borrow requests and due dates arrive. Emails link here (/profile#alerts).
function AlertChannel({ channel, onChange }) {
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");
  const box = useRef(null);
  useEffect(() => {
    if (window.location.hash === "#alerts") box.current?.scrollIntoView({ block: "center" });
  }, []);

  const choose = async (next) => {
    if (next === channel) return;
    setSaving(next);
    setError("");
    try {
      onChange((await setAlertChannel(next)).channel);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div ref={box} id="alerts" className="mt-5 pt-5 border-t border-border">
      <h3 id="alerts-heading" className="text-sm font-medium">{t("Where to get borrow requests and due dates")}</h3>
      <div role="radiogroup" aria-labelledby="alerts-heading" className="grid sm:grid-cols-3 gap-2 mt-3">
        {[["both", t("WhatsApp and email")], ["whatsapp", t("WhatsApp only")], ["email", t("Email only")]].map(([value, label]) => {
          const selected = (saving || channel) === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!!saving}
              onClick={() => choose(value)}
              className={`min-h-11 px-2 py-2 text-sm rounded-lg border transition-colors ${
                selected ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border hover:bg-accent"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground mt-3">{t("Some messages, like requests for more time and deposits, always come by email.")}</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </div>
  );
}

// Profile: connect or disconnect, and choose where alerts arrive.
export function WhatsAppCard({ onDisconnected }) {
  const [link, setLink] = useWhatsAppLink(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!link?.available) return null;
  const linked = link.status === "linked";

  const disconnect = async () => {
    setBusy(true);
    setError("");
    try {
      await disconnectWhatsApp();
      onDisconnected?.(link.phone);
      setLink({ ...link, status: "none", phone: null });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-8 bg-card border border-border rounded-2xl p-6">
      <h2 className="font-fraunces text-lg font-medium mb-1">{t("Dewey on WhatsApp")}</h2>
      <p className="text-sm text-muted-foreground">
        {linked
          ? rich("Connected to <0>{phone}</0>. Books you text to Dewey go on this shelf.", { phone: maskPhone(link.phone) }, [<span dir="ltr" className="font-medium text-foreground whitespace-nowrap" />])
          : t("Connect your WhatsApp so books you text to Dewey go on this shelf, not a separate one.")}
      </p>
      <div className="mt-4">
        {linked
          ? <Button variant="outline" onClick={disconnect} disabled={busy}>{t("Disconnect")}</Button>
          : <Button asChild className="gap-2"><Link to={connectUrl("/profile")}><MessageCircle className="w-4 h-4" /> {t("Connect WhatsApp")}</Link></Button>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {linked && <AlertChannel channel={link.channel} onChange={(channel) => setLink({ ...link, channel })} />}
    </div>
  );
}

// Dashboard: a nudge for people who signed up before the step existed.
export function WhatsAppBanner({ user }) {
  const [hidden, setHidden] = useState(false);
  const wanted = wantsWhatsAppStep(user) && !hidden;
  const [link] = useWhatsAppLink(wanted);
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
