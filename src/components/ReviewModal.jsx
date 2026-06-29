import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import StarRating from "@/components/StarRating";

// Collects a lender's review of a borrower after a book comes back.
// `historyRecord` is a LendingHistory row; `currentUser` is the lender.
export default function ReviewModal({ historyRecord, currentUser, onSaved, onClose }) {
  const [rating, setRating] = useState(0);
  const [conditionScore, setConditionScore] = useState(0);
  const [communicationScore, setCommunicationScore] = useState(0);
  const [returnedOnTime, setReturnedOnTime] = useState((historyRecord.days_overdue || 0) === 0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    if (!rating) {
      setError("Please give an overall star rating.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const review = await base44.entities.Review.create({
        lending_history_id: historyRecord.id,
        book_id: historyRecord.book_id,
        book_title: historyRecord.book_title,
        reviewer_email: currentUser.email,
        reviewer_name: currentUser.full_name || "",
        reviewee_email: historyRecord.borrower_email,
        reviewee_name: historyRecord.borrower_name || "",
        rating,
        condition_score: conditionScore || rating,
        communication_score: communicationScore || rating,
        returned_on_time: returnedOnTime,
        comment: comment.trim(),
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
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-border sticky top-0 bg-card">
          <h2 className="font-fraunces text-xl font-medium">Review Borrower</h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="min-touch"><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-5">
          <div className="text-sm text-muted-foreground">
            How did it go with{" "}
            <span className="font-medium text-foreground">{historyRecord.borrower_name || historyRecord.borrower_email}</span>{" "}
            and <span className="font-medium text-foreground">"{historyRecord.book_title}"</span>?
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Overall</Label>
            <StarRating value={rating} onChange={setRating} />
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Book condition on return</Label>
            <StarRating value={conditionScore} onChange={setConditionScore} size="w-5 h-5" />
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Communication</Label>
            <StarRating value={communicationScore} onChange={setCommunicationScore} size="w-5 h-5" />
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={returnedOnTime}
              onChange={(e) => setReturnedOnTime(e.target.checked)}
              className="w-4 h-4 rounded border-border accent-primary"
            />
            <span className="text-sm">Returned on time</span>
          </label>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Notes (optional)</Label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Anything you'd like to add…"
              rows={3}
            />
          </div>

          {error && (
            <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border safe-bottom">
          <Button variant="outline" onClick={onClose} className="flex-1 min-touch">Cancel</Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 min-touch bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Submit Review"}
          </Button>
        </div>
      </div>
    </div>
  );
}