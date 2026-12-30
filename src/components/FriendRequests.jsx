import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getConnections } from "@/lib/preload";
import { useRemembered } from "@/lib/remembered";
import { personName } from "@/lib/personName";
import { t, tServer } from "@/i18n";

// People who asked to be friends and are waiting for an answer. Renders nothing without any.
export default function FriendRequests({ className, onAnswered }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [requests, setRequests] = useRemembered("friend-requests", []);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const email = (user?.email || "").toLowerCase();

  useEffect(() => {
    if (!email) return;
    getConnections()
      .then((data) => setRequests((data.connections || []).filter((c) => c.status === "pending" && (c.recipient_email || "").toLowerCase() === email)))
      .catch((e) => console.error("Failed to load friend requests", e));
  }, [email]);

  const answer = async (request, action) => {
    setBusy(request.id);
    setError("");
    try {
      await api.functions.invoke("respondFriendRequest", { connection_id: request.id, action });
      setRequests((prev) => prev.filter((r) => r.id !== request.id));
      onAnswered?.();
    } catch (e) {
      setError(tServer(e?.response?.data?.error) || t("Something went wrong. Please try again."));
    } finally {
      setBusy("");
    }
  };

  const nameOf = (r) => personName(r.requester_name, r.requester_email, t("Someone from WhatsApp"));
  const decline = async (r) => {
    if (await confirm({ title: t("Decline this request?"), description: t("{name} won't be told.", { name: nameOf(r) }), confirmText: t("Decline") })) answer(r, "decline");
  };

  if (requests.length === 0) return null;

  return (
    <section className={cn("bg-card border border-primary/30 rounded-2xl p-4", className)}>
      <h2 className="font-fraunces text-base font-semibold flex items-center gap-2">
        <UserPlus className="w-4 h-4 text-primary" /> {t("Friend requests")}
      </h2>
      <p className="text-xs text-muted-foreground mt-1">{t("If you accept, you'll see each other's books.")}</p>
      <ul className="mt-2 divide-y divide-border">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5">
            <p className="flex-1 min-w-[10rem] text-sm font-medium truncate"><bdi>{nameOf(r)}</bdi></p>
            <Button size="sm" onClick={() => answer(r, "accept")} disabled={busy === r.id}>{t("Accept")}</Button>
            <Button size="sm" variant="outline" onClick={() => decline(r)} disabled={busy === r.id}>{t("Decline")}</Button>
          </li>
        ))}
      </ul>
      {error && <p className="text-xs text-destructive mt-2">{error}</p>}
    </section>
  );
}
