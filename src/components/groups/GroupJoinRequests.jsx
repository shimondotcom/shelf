import { useState } from "react";
import { Check, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { personName, shownEmail } from "@/lib/personName";

// People waiting to be let in through the group's shareable link.
export default function GroupJoinRequests({ requests, onChanged }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  if (requests.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("No one is waiting to join right now.")}</p>;
  }

  const respond = async (request, action) => {
    setBusyId(request.id);
    setError(null);
    try {
      await api.functions.invoke("respondGroupJoinRequest", { request_id: request.id, action });
      await onChanged?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Could not update this request."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <ul className="divide-y divide-border border border-border rounded-xl bg-card overflow-hidden">
        {requests.map((r) => (
          <li key={r.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{personName(r.requester_name, r.requester_email)}</p>
                <p className="text-xs text-muted-foreground truncate">{shownEmail(r.requester_email)}</p>
                {r.message && <p className="text-xs text-muted-foreground mt-1">{r.message}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  className="h-8 gap-1"
                  disabled={busyId === r.id}
                  onClick={() => respond(r, "approve")}
                >
                  <Check className="w-3.5 h-3.5" /> {t("Approve")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 gap-1 text-muted-foreground"
                  disabled={busyId === r.id}
                  onClick={() => respond(r, "decline")}
                >
                  <X className="w-3.5 h-3.5" /> {t("Decline")}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}