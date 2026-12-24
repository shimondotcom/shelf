import { useState } from "react";
import { MoreHorizontal, ShieldCheck, Shield, UserMinus } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { t } from "@/i18n";
import { personName, shownEmail } from "@/lib/personName";

// Members list. Admins get a menu on each row, except the last admin: a group always keeps one.
export default function GroupMembers({ members, isAdmin, onChanged }) {
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const admins = members.filter((m) => m.role === "admin").length;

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
          <li key={m.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium break-words">
                {personName(m.user_name, m.user_email) || t("A member")}
                {m.isMe && <span className="text-muted-foreground font-normal"> {t("(you)")}</span>}
              </p>
              <p className="text-xs text-muted-foreground break-all">{shownEmail(m.user_email)}</p>
            </div>
            {m.role === "admin" && (
              <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="w-3 h-3" /> {t("Admin")}
              </span>
            )}
            {isAdmin && (m.role !== "admin" || admins > 1) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="shrink-0 h-8 w-8 -me-2 text-muted-foreground"
                    disabled={busyId === m.id}
                    aria-label={t("Options for {title}", { title: personName(m.user_name, m.user_email) || t("A member") })}
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => act(m, m.role === "admin" ? "demote" : "promote")}>
                    <Shield className="w-4 h-4 me-2" /> {m.role === "admin" ? t("Make member") : t("Make admin")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => act(m, "remove")} className="text-destructive focus:text-destructive">
                    <UserMinus className="w-4 h-4 me-2" /> {t("Remove")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}