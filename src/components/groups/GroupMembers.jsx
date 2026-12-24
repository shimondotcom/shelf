import { useState } from "react";
import { ShieldCheck, Shield, UserMinus } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { t } from "@/i18n";
import { personName } from "@/lib/personName";

// Members list with the admin controls. A group always keeps one admin.
export default function GroupMembers({ members, isAdmin, onChanged }) {
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const act = async (membership, action) => {
    if (action === "remove") {
      const ok = await confirm({
        title: t("Remove member?"),
        description: t("{userName} will lose access to this group and its books.", { userName: personName(membership.user_name, membership.user_email) || t("A member") }),
        confirmText: t("Remove"),
      });
      if (!ok) return;
    }
    setBusyId(membership.id);
    setError(null);
    try {
      await api.functions.invoke("updateGroupMember", { membership_id: membership.id, action });
      await onChanged?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Could not update this member."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <ul className="divide-y divide-border border border-border rounded-xl bg-card overflow-hidden">
        {members.map((m) => (
          <li
            key={m.id}
            className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium break-words">
                {personName(m.user_name, m.user_email) || t("A member")}
                {m.isMe && <span className="text-muted-foreground font-normal"> {t("(you)")}</span>}
              </p>
              <p className="text-xs text-muted-foreground break-all">{m.user_email}</p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
              {m.role === "admin" ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
                  <ShieldCheck className="w-3 h-3" /> {t("Admin")}
                </span>
              ) : (
                <span className="text-[11px] text-muted-foreground">{t("Member")}</span>
              )}

              {isAdmin && (
                <>
                  {m.role === "admin" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={busyId === m.id}
                      onClick={() => act(m, "demote")}
                    >
                      {t("Make member")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1"
                      disabled={busyId === m.id}
                      onClick={() => act(m, "promote")}
                    >
                      <Shield className="w-3 h-3" /> {t("Make admin")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive gap-1"
                    disabled={busyId === m.id}
                    onClick={() => act(m, "remove")}
                  >
                    <UserMinus className="w-3 h-3" /> {t("Remove")}
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}