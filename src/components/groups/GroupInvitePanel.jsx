import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Copy, Check, Link2, RefreshCw, Loader2, Mail, QrCode } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import GroupPublic from "@/components/groups/GroupPublic";
import GroupInviteFriends from "@/components/groups/GroupInviteFriends";
import WhatsAppInvite from "@/components/WhatsAppInvite";
import { t } from "@/i18n";

// What the Invite button opens. Members get the WhatsApp message and the QR code. Admins get
// everything: friends who are already on Shelf
// first, then WhatsApp and email. The web link, where an admin
// approves each person, is folded away together with turning the links off.
export default function GroupInvitePanel({ group, isAdmin, onChanged }) {
  const confirm = useConfirm();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [emailError, setEmailError] = useState(null);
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
    setEmailError(null);
    setNotice(null);
    try {
      await api.functions.invoke("inviteToGroup", { group_id: group.id, email: email.trim() });
      setNotice(t("Invitation sent to {email}.", { email: email.trim() }));
      setEmail("");
      await onChanged?.();
    } catch (e2) {
      setEmailError(e2?.response?.data?.error || e2?.message || t("Could not send the invitation."));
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
      {isAdmin && <GroupInviteFriends groupId={group.id} onInvited={onChanged} />}

      {/* Keyed by the join link, so replacing or turning that off clears the shown message */}
      {group.join_link_active && <WhatsAppInvite key={group.join_token} groupId={group.id} />}

      {group.join_link_active && (
        <div>
          <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-primary" /> {t("QR code")}
          </p>
          <p className="text-xs text-muted-foreground mb-3">
            {t("Put it on a screen or print it. Anyone who scans it and presses send is in the group right away, without approval.")}
          </p>
          <Button type="button" variant="outline" className="gap-1.5" asChild>
            <Link to={`/groups/${group.id}/qr`}><QrCode className="w-4 h-4" /> {t("Show the QR code")}</Link>
          </Button>
        </div>
      )}

      {isAdmin && group.join_link_active && (
        <div>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            {t("Members can share the link and QR code")}
            <Switch checked={group.members_share} disabled={busy} onCheckedChange={(on) => updateGroup({ members_share: on })} />
          </label>
          {!group.members_share && (
            <p className="text-xs text-muted-foreground mt-1.5">{t("A link someone already has keeps working until you create a new one.")}</p>
          )}
        </div>
      )}

      {isAdmin && group.join_link_active && <GroupPublic group={group} busy={busy} onSave={(city) => updateGroup({ city })} />}

      {isAdmin && (
        <>
          {/* Invite by email */}
          <div>
            <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-primary" /> {t("Invite someone by email")}
            </p>
            <form onSubmit={sendInvite} className="flex gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError(null); }}
                placeholder="name@example.com"
                aria-label={t("Email")}
                className="min-w-0"
              />
              <Button type="submit" disabled={sending || !email.trim()} className="gap-1.5 shrink-0">
                {sending && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("Send invite")}
              </Button>
            </form>
            {notice && <p className="text-xs text-green-700 dark:text-green-400 mt-2">{notice}</p>}
            {emailError && <p role="alert" className="text-sm text-destructive mt-2">{emailError}</p>}
          </div>

          {/* Shareable link */}
          <details open={!group.join_link_active || undefined} className="group border-t border-border pt-4">
            <summary className="flex items-center gap-1.5 text-sm font-medium cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <Link2 className="w-4 h-4 text-muted-foreground" /> {t("Shareable join link")}
              <ChevronDown className="w-4 h-4 ms-auto text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <p className="text-xs text-muted-foreground mt-2 mb-2">
              {t("Anyone with this link can ask to join, and you approve each request. Turning it off or replacing it does the same to the WhatsApp link and the QR code.")}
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
          </details>
        </>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}