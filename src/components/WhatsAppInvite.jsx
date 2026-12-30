import { useEffect, useState } from "react";
import { Check, Copy, Loader2, MessageCircle, RefreshCw, Ticket } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { inviteOnly } from "@/lib/waitlist";
import { t, tn } from "@/i18n";

// The address wa.me redirects to. Going through wa.me/?text= turns emoji into "�".
const shareUrl = (text) => `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

// The same invite Dewey hands out in the chat: a message with a link that opens WhatsApp.
// Pressing send there creates the person's account and connects them, with no approval
// step. With groupId it's the group's link, otherwise your own.
// bare: without the heading and explanation, where the page says it already.
export default function WhatsAppInvite({ groupId, bare = false }) {
  const confirm = useConfirm();
  const [message, setMessage] = useState("");
  const [left, setLeft] = useState(null); // invites left while Shelf is invite-only; null for admins, who have no limit
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const load = async (options = {}) => {
    setBusy(true);
    setError("");
    try {
      const res = await api.functions.invoke("getInviteLink", { ...(groupId ? { group_id: groupId } : {}), ...options });
      setMessage(res.data.message);
      setLeft(res.data.left ?? null);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load();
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
      {message && !groupId && inviteOnly() && <InvitesLeft left={left} />}
      {!bare && <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
        <MessageCircle className="w-4 h-4 text-primary" /> {t("Invite on WhatsApp")}
      </p>}
      {!bare && <p className="text-xs text-muted-foreground mb-3">
        {groupId
          ? t("Drop this in your group chat. People tap the link and press send, and they're in the group right away, without approval.")
          : t("Send this to friends who live near you. They tap the link and press send, and Dewey connects you. No app or password needed.")}
      </p>}

      {message ? (
        <>
          <p dir="auto" className={`text-sm whitespace-pre-wrap break-words ${bare ? "bg-card" : "bg-accent/40"} border border-border rounded-xl p-3 mb-3`}>{message}</p>
          <div className="flex flex-wrap gap-2">
            <a href={shareUrl(message)} target="_blank" rel="noopener noreferrer">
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
      ) : !error ? (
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

function InvitesLeft({ left }) {
  return (
    <div className="flex items-start gap-3 bg-primary/10 rounded-xl p-3 mb-5">
      <Ticket className="w-5 h-5 text-primary shrink-0 mt-0.5" />
      {left === 0 ? (
        <p className="text-sm">{t("You've used all your invites for now. Friends who are already on Shelf can still connect with you, and new people join the waitlist.")}</p>
      ) : (
        <div>
          <p className="font-semibold">
            {left === null ? t("You have unlimited invites.") : tn(left, "You have {count} invite left.", "You have {count} invites left.")}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {left === null ? t("Shelf is invite-only for now") : t("Shelf is invite-only for now. Each new friend who joins uses one.")}
          </p>
        </div>
      )}
    </div>
  );
}

const tError = (e) => e?.response?.data?.error || e?.message || t("Could not get the invite. Try again.");
