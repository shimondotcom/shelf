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

// Asks the owner for an optional note explaining why they're declining a borrow request.
export default function DeclineRequestDialog({ request, onConfirm, onCancel, busy }) {
  const [note, setNote] = useState("");

  const isCancel = request?.status === "approved";

  return (
    <Dialog open={!!request} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isCancel ? "Cancel this loan?" : "Decline this request?"}</DialogTitle>
          <DialogDescription>
            {request?.requester_name || request?.requester_email} will be notified about{" "}
            <span className="font-medium text-foreground">"{request?.book_title}"</span>.
            You can add a short note to let them know why (optional).
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. I've promised this book to someone else right now — try again next month!"
          rows={3}
          maxLength={300}
        />
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            Keep Request
          </Button>
          <Button variant="destructive" onClick={() => onConfirm(note.trim())} disabled={busy}>
            {isCancel ? "Cancel Loan" : "Decline Request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}