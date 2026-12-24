import { useState } from "react";
import { Copy, Check, Link2, RefreshCw, Loader2, Mail } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import WhatsAppInvite from "@/components/WhatsAppInvite";
import { t } from "@/i18n";

// Admin controls: invite by email, share the join link, regenerate or turn it off.
export default function GroupInvitePanel({ group, invitations, onChanged }) {
  const confirm = useConfirm();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const joinUrl = group.join_token
    ? `${window.location.origin}/group-invite/${group.join_token}`
    : "";

  const updateGroup = async (payload) => {
    setBusy(true);
    setError(null);
    try {
      await api.functions.invoke("updateLendingGroup", { group_id: group.id, ...payload });
      await onChanged?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Could not update the link."));
    } finally {
      setBusy(false);
    }
  };

  const sendInvite = async (e) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      await api.functions.invoke("inviteToGroup", { group_id: group.id, email: email.trim() });
      setNotice(t("Invitation sent to {email}.", { email: email.trim() }));
      setEmail("");
      await onChanged?.();
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t("Could not send the invitation."));
    } finally {
      setSending(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t("Could not copy — select the link and copy it manually."));
    }
  };

  const regenerate = async () => {
    const ok = await confirm({
      title: t("Create a new link?"),
      description: t("The old link stops working immediately. Anyone who already has it will need the new one."),
      confirmText: t("Create new link"),
    });
    if (ok) await updateGroup({ regenerate_link: true });
  };

  return (
    <div className="space-y-6">
      {/* Keyed by the join link, so replacing or turning that off clears the shown message */}
      {group.join_link_active && <WhatsAppInvite key={group.join_token} groupId={group.id} />}

      {/* Invite by email */}
      <div>
        <h3 className="text-sm font-medium mb-1.5 inline-flex items-center gap-1.5">
          <Mail className="w-4 h-4 text-muted-foreground" /> {t("Invite someone")}
        </h3>
        <p className="text-xs text-muted-foreground mb-2">
          {t("Only admins can invite people.")}
        </p>
        <form onSubmit={sendInvite} className="flex flex-col sm:flex-row gap-2">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="sm:max-w-xs"
          />
          <Button type="submit" disabled={sending || !email.trim()} className="gap-1.5">
            {sending && <Loader2 className="w-4 h-4 animate-spin" />}
            {t("Send invite")}
          </Button>
        </form>
        {notice && <p className="text-xs text-green-700 mt-2">{notice}</p>}
      </div>

      {/* Shareable link */}
      <div>
        <h3 className="text-sm font-medium mb-1.5 inline-flex items-center gap-1.5">
          <Link2 className="w-4 h-4 text-muted-foreground" /> {t("Shareable join link")}
        </h3>
        <p className="text-xs text-muted-foreground mb-2">
          {t("Anyone with this link can ask to join, and you approve each request. Turning it off or replacing it does the same to the WhatsApp link.")}
        </p>

        {group.join_link_active ? (
          <>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input readOnly value={joinUrl} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
              <Button type="button" variant="outline" onClick={copyLink} className="gap-1.5 shrink-0">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? t("Copied") : t("Copy")}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              <Button type="button" variant="ghost" size="sm" className="gap-1.5" disabled={busy} onClick={regenerate}>
                <RefreshCw className="w-3.5 h-3.5" /> {t("Create new link")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                disabled={busy}
                onClick={() => updateGroup({ join_link_active: false })}
              >
                {t("Turn off link")}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-muted-foreground">{t("The join link is off.")}</p>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => updateGroup({ join_link_active: true })}>
              {t("Turn link back on")}
            </Button>
          </div>
        )}
      </div>

      {/* Pending invitations */}
      {invitations.length > 0 && (
        <div>
          <h3 className="text-sm font-medium mb-1.5">{t("Invited, not joined yet")}</h3>
          <ul className="text-sm text-muted-foreground space-y-1">
            {invitations.map((i) => (
              <li key={i.id} className="truncate">
                {i.invited_name ? `${i.invited_name} — ` : ""}
                {i.invited_email}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}