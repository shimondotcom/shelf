import { useState } from "react";
import { ShieldCheck, Shield, UserMinus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";

// Members list with the admin controls. A group always keeps one admin.
export default function GroupMembers({ members, isAdmin, onChanged }) {
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const act = async (membership, action) => {
    if (action === "remove") {
      const ok = await confirm({
        title: "Remove member?",
        description: `${membership.user_name || membership.user_email} will lose access to this group and its books.`,
        confirmText: "Remove",
      });
      if (!ok) return;
    }
    setBusyId(membership.id);
    setError(null);
    try {
      await base44.functions.invoke("updateGroupMember", { membership_id: membership.id, action });
      await onChanged?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Could not update this member.");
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
                {m.user_name || m.user_email}
                {m.isMe && <span className="text-muted-foreground font-normal"> (you)</span>}
              </p>
              <p className="text-xs text-muted-foreground break-all">{m.user_email}</p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
              {m.role === "admin" ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
                  <ShieldCheck className="w-3 h-3" /> Admin
                </span>
              ) : (
                <span className="text-[11px] text-muted-foreground">Member</span>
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
                      Make member
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1"
                      disabled={busyId === m.id}
                      onClick={() => act(m, "promote")}
                    >
                      <Shield className="w-3 h-3" /> Make admin
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive gap-1"
                    disabled={busyId === m.id}
                    onClick={() => act(m, "remove")}
                  >
                    <UserMinus className="w-3 h-3" /> Remove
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