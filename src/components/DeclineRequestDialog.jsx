import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { rich, t } from "@/i18n";
import { personName } from "@/lib/personName";

// Asks the owner for an optional note explaining why they're declining a borrow request.
export default function DeclineRequestDialog({ request, onConfirm, onCancel, busy }) {
  const [note, setNote] = useState("");

  const isCancel = request?.status === "approved";

  return (
    <Dialog open={!!request} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isCancel ? t("Cancel this loan?") : t("Decline this request?")}</DialogTitle>
          <DialogDescription>
            {rich("{requesterName} will be notified about <0>\"{bookTitle}\"</0>. You can add a short note to let them know why (optional).", { requesterName: personName(request?.requester_name, request?.requester_email), bookTitle: request?.book_title }, [<span className="font-medium text-foreground" />])}
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("e.g. I've promised this book to someone else right now — try again next month!")}
          rows={3}
          maxLength={300}
        />
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            {t("Keep Request")}
          </Button>
          <Button variant="destructive" onClick={() => onConfirm(note.trim())} disabled={busy}>
            {isCancel ? t("Cancel Loan") : t("Decline Request")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}