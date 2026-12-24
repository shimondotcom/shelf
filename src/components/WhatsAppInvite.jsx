import { useEffect, useState } from "react";
import { Check, Copy, Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { t } from "@/i18n";

// WhatsApp on a computer garbles emoji in a share link, and a group's name can have one.
const withoutEmoji = (text) => text.replace(/ ?[\u{10000}-\u{10FFFF}]\u{FE0F}?/gu, "");

// The same invite Dewey hands out in the chat: a message with a link that opens WhatsApp.
// Pressing send there creates the person's account and connects them, with no approval
// step. With groupId it's the group's link, otherwise your own, which shows right away.
export default function WhatsAppInvite({ groupId }) {
  const confirm = useConfirm();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const load = async (options = {}) => {
    setBusy(true);
    setError("");
    try {
      const res = await api.functions.invoke("getInviteLink", { ...(groupId ? { group_id: groupId } : {}), ...options });
      setMessage(res.data.message);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!groupId) load();
  }, [groupId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t("Could not copy — select the link and copy it manually."));
    }
  };

  const reset = async () => {
    const ok = await confirm({
      title: t("Create a new link?"),
      description: t("The old link stops working immediately. Anyone who already has it will need the new one."),
      confirmText: t("Create new link"),
    });
    if (ok) await load({ reset: true });
  };

  return (
    <div>
      <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
        <MessageCircle className={`w-4 h-4 ${groupId ? "text-muted-foreground" : "text-primary"}`} /> {t("Invite on WhatsApp")}
      </p>
      <p className="text-xs text-muted-foreground mb-3">
        {groupId
          ? t("Drop this in your group chat. People tap the link and press send, and they're in the group right away, without approval.")
          : t("Send this to friends. They tap the link and press send, and you're connected. No app or password needed.")}
      </p>

      {message ? (
        <>
          <p dir="auto" className="text-sm whitespace-pre-wrap break-words bg-accent/40 border border-border rounded-xl p-3 mb-3">{message}</p>
          <div className="flex flex-wrap gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(withoutEmoji(message))}`} target="_blank" rel="noopener noreferrer">
              <Button type="button" className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90">
                <MessageCircle className="w-4 h-4" /> {t("Share on WhatsApp")}
              </Button>
            </a>
            <Button type="button" variant="outline" onClick={copy} className="gap-1.5">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? t("Copied") : t("Copy")}
            </Button>
            {!groupId && (
              <Button type="button" variant="ghost" onClick={reset} disabled={busy} className="gap-1.5 px-2 text-xs text-muted-foreground">
                <RefreshCw className="w-3.5 h-3.5" /> {t("Create new link")}
              </Button>
            )}
          </div>
        </>
      ) : !groupId && !error ? (
        <div className="h-36 rounded-xl bg-muted animate-pulse" />
      ) : (
        <Button type="button" variant="outline" onClick={() => load()} disabled={busy} className="gap-1.5">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {t("Get the invite message")}
        </Button>
      )}
      {error && <p className="text-xs text-destructive mt-2">{error}</p>}
    </div>
  );
}

const tError = (e) => e?.response?.data?.error || e?.message || t("Could not get the invite. Try again.");
