import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import StarRating from "@/components/StarRating";

// Lightweight, stars-only prompt for a lender to rate a borrower after a
// book comes back. Saves a Review record with just the overall rating.
// `notification` is the book_returned_lender Notification; `currentUser` is the lender.
export default function RateBorrowerModal({ notification, currentUser, onSaved, onClose }) {
  const [rating, setRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    if (!rating) {
      setError("Please tap a star rating.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const review = await base44.entities.Review.create({
        book_id: notification.book_id,
        book_title: notification.book_title,
        reviewer_email: currentUser.email,
        reviewer_name: currentUser.full_name || "",
        reviewee_email: notification.borrower_email,
        reviewee_name: notification.borrower_name || "",
        rating,
      });
      onSaved?.(review);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">Rate Borrower</h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="min-touch"><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-5 text-center">
          <p className="text-sm text-muted-foreground">
            How was lending{" "}
            <span className="font-medium text-foreground">"{notification.book_title}"</span>
            {notification.borrower_name && (
              <> to <span className="font-medium text-foreground">{notification.borrower_name}</span></>
            )}?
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

        <div className="flex gap-2 p-5 border-t border-border safe-bottom">
          <Button variant="outline" onClick={onClose} className="flex-1 min-touch">Not now</Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Submit Rating"}
          </Button>
        </div>
      </div>
    </div>
  );
}