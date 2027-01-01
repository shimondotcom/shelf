import { useState } from "react";
import { Check, Copy, Loader2, MessageCircle, UserPlus } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendUrl } from "@/components/LoanInvite";
import { t } from "@/i18n";

/**
 * Adding a friend by phone number: a message to send from one's own WhatsApp, with the personal
 * invite link, or for a friend with an email account, the link that connects their number to it.
 */
export default function AddByPhone() {
  const [number, setNumber] = useState("");
  const [invite, setInvite] = useState(null); // { phone, message, connect_message }
  const [hasAccount, setHasAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setInvite((await api.functions.invoke("getInviteLink", { phone: number })).data);
      setHasAccount(false);
    } catch (err) {
      setError(err?.response?.data?.error || t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!invite) {
    return (
      <form onSubmit={add}>
        <p className="text-xs text-muted-foreground mb-3">
          {t("You'll get a message to send them on WhatsApp. When they tap the link and press send, Dewey connects you. Shelf doesn't keep the number.")}
        </p>
        <div className="flex gap-2">
          <Input type="tel" inputMode="tel" autoComplete="off" dir="ltr" aria-label={t("Your friend's phone number")} placeholder="+972 54 123 4567"
            value={number} onChange={(e) => { setNumber(e.target.value); setError(""); }} className="flex-1" />
          <Button type="submit" variant="outline" disabled={busy || !number.trim()} className="gap-1.5 shrink-0">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            {t("Add")}
          </Button>
        </div>
        {error && <p role="alert" className="text-xs mt-2 text-destructive">{error}</p>}
      </form>
    );
  }

  const message = hasAccount ? invite.connect_message : invite.message;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Could not copy", err);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">{t("One more step: send them this")}</p>
        <bdi dir="ltr" className="text-xs text-muted-foreground whitespace-nowrap">{invite.phone}</bdi>
      </div>
      <p dir="auto" className="text-sm whitespace-pre-wrap break-words bg-muted rounded-xl p-3">{message}</p>
      <label className="flex items-center gap-2 text-sm min-h-[40px] cursor-pointer">
        <input type="checkbox" checked={hasAccount} onChange={(e) => { setHasAccount(e.target.checked); setCopied(false); }} className="w-4 h-4 accent-primary shrink-0" />
        {t("They already use Shelf with an email")}
      </label>
      {hasAccount && (
        <p className="text-xs text-muted-foreground">
          {t("This connects their WhatsApp to the account they have, so they don't get a second one. If you aren't friends on Shelf yet, add them by email too.")}
        </p>
      )}
      <Button asChild className="w-full min-touch gap-2">
        <a href={sendUrl({ phone: invite.phone, message })} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Send on WhatsApp")}</a>
      </Button>
      <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" onClick={() => { setInvite(null); setNumber(""); }} className="px-2 text-muted-foreground">{t("Another number")}</Button>
        <Button type="button" variant="ghost" onClick={copy} className="gap-1.5 text-muted-foreground">
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? t("Copied") : t("Copy")}
        </Button>
      </div>
    </div>
  );
}
