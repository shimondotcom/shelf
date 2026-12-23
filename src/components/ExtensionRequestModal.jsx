import { useState } from "react";
import { X, Loader2, CalendarClock, CheckCircle2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { locale, rich, t } from "@/i18n";

export default function ExtensionRequestModal({ book, onClose, onRequested }) {
  // Default the requested date to 14 days past the current due date.
  const defaultDate = (() => {
    const base = book.due_date ? new Date(book.due_date) : new Date();
    base.setDate(base.getDate() + 14);
    return base.toISOString().split("T")[0];
  })();

  const [requestedDate, setRequestedDate] = useState(defaultDate);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);

  const minDate = book.due_date
    ? new Date(new Date(book.due_date).getTime() + 86400000).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];

  const handleSubmit = async () => {
    if (!requestedDate) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.functions.invoke("handleExtensionRequest", {
        action: "request",
        book_id: book.id,
        book_title: book.title,
        library_id: book.library_id,
        requested_due_date: requestedDate,
        reason,
      });
      setSent(true);
    } catch (e) {
      setError(e?.response?.data?.error || t("Couldn't send your request. Please try again."));
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div className="relative bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="font-fraunces text-lg font-medium flex items-center gap-2">
            <CalendarClock className="w-4 h-4" /> {t("Request more time")}
          </h2>
          <Button variant="ghost" size="icon" onClick={sent ? () => { onRequested?.(); onClose(); } : onClose}><X className="w-4 h-4" /></Button>
        </div>

        {sent ? (
          <>
            <div className="p-6 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto" />
              <p className="font-fraunces text-lg font-medium">{t("Request sent!")}</p>
              <p className="text-sm text-muted-foreground">
                {t("{ownerName} needs to approve it. The new due date will only update once they do — we'll notify you.", { ownerName: book.owner_name || t("The owner") })}
              </p>
            </div>
            <div className="flex gap-2 px-4 py-3 border-t border-border">
              <Button
                onClick={() => { onRequested?.(); onClose(); }}
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {t("Got it")}
              </Button>
            </div>
          </>
        ) : (
        <>
        <div className="p-4 space-y-4">
          <p className="text-sm text-muted-foreground">
            {rich("Ask {ownerName} to extend the due date for <0>\"{title}\"</0>.", { ownerName: book.owner_name || t("the owner"), title: book.title }, [<strong />])}
          </p>

          {book.due_date && (
            <p className="text-xs text-muted-foreground">
              {t("Current due date: {dueDate}", { dueDate: new Date(book.due_date).toLocaleDateString(locale) })}
            </p>
          )}

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("New due date")}</Label>
            <Input
              type="date"
              value={requestedDate}
              min={minDate}
              onChange={(e) => setRequestedDate(e.target.value)}
            />
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Reason (optional)")}</Label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("Almost done, just need a few more days…")}
              rows={2}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <div className="flex gap-2 px-4 py-3 border-t border-border">
          <Button variant="outline" onClick={onClose} className="flex-1">{t("Cancel")}</Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting || !requestedDate}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Send Request")}
          </Button>
        </div>
        </>
        )}
      </div>
    </div>
  );
}