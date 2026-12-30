import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import StarRating from "@/components/StarRating";
import { rich, t } from "@/i18n";

// The single, streamlined borrower-rating prompt for the whole app. Used from
// the "book returned" notification AND from a book's lending-history row, so
// there is only one rating UI. Stars only — the backend links the review to
// the matching loan (and de-dupes) so a loan can't be rated twice from
// different entry points.
export default function RateBorrowerModal({
  borrowerEmail,
  borrowerName,
  bookId,
  bookTitle,
  lendingHistoryId,
  notificationId,
  onSaved,
  onClose,
}) {
  const [rating, setRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    if (!rating) {
      setError(t("Please tap a star rating."));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.functions.invoke("submitReview", {
        reviewee_email: borrowerEmail,
        reviewee_name: borrowerName || "",
        book_id: bookId,
        book_title: bookTitle,
        lending_history_id: lendingHistoryId,
        notification_id: notificationId,
        rating,
      });
      onSaved?.(data?.review);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <h2 className="font-fraunces text-xl font-medium">{t("Rate Borrower")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="min-touch"><X className="w-4 h-4" /></Button>
        </div>

        <div className="window-body p-5 space-y-5 text-center">
          <p className="text-sm text-muted-foreground">
            {rich(
              borrowerName ? "How was lending <0>\"{bookTitle}\"</0> to <0>{borrowerName}</0>?" : "How was lending <0>\"{bookTitle}\"</0>?",
              { bookTitle, borrowerName },
              [<span className="font-medium text-foreground" />],
            )}
          </p>

          <div className="flex justify-center">
            <StarRating value={rating} onChange={setRating} size="w-8 h-8" />
          </div>

          {error && (
            <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border shrink-0">
          <Button variant="outline" onClick={onClose} className="flex-1 min-touch">{t("Not now")}</Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Submit Rating")}
          </Button>
        </div>
      </div>
    </div>
  );
}