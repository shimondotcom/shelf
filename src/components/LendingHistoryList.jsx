import { useState, useEffect } from "react";
import { User, Star } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import StarRating from "@/components/StarRating";
import RateBorrowerModal from "@/components/RateBorrowerModal";

export default function LendingHistoryList({ bookId }) {
  const [history, setHistory] = useState([]);
  const [reviewsByHistory, setReviewsByHistory] = useState({});
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(null);

  const load = async () => {
    const [h, me, reviews] = await Promise.all([
      base44.entities.LendingHistory.filter({ book_id: bookId }),
      base44.auth.me().catch(() => null),
      base44.entities.Review.filter({ book_id: bookId }).catch(() => []),
    ]);
    setHistory(h.sort((a, b) => new Date(b.checked_out_date) - new Date(a.checked_out_date)));
    const map = {};
    for (const r of reviews) {
      if (r.lending_history_id) map[r.lending_history_id] = r;
    }
    setReviewsByHistory(map);
    setCurrentUser(me);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [bookId]);

  const handleReviewSaved = (review) => {
    setReviewsByHistory((prev) => ({ ...prev, [review.lending_history_id]: review }));
    setReviewing(null);
  };

  if (loading || history.length === 0) return null;

  return (
    <div className="mt-8">
      <h2 className="font-fraunces text-xl font-medium mb-4">Lending History</h2>
      <div className="space-y-3">
        {history.map((h) => {
          const review = reviewsByHistory[h.id];
          const isReturned = h.status === "returned_on_time" || h.status === "returned_late";
          // Only the lender (owner) can review, and only on returned loans.
          const canReview =
            isReturned && !review && currentUser && h.borrower_email !== currentUser.email;

          return (
            <div key={h.id} className="flex items-start gap-3 text-sm border-b border-border pb-3 last:border-0">
              <User className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
              <div className="flex-1">
                <span className="font-medium">{h.borrower_name || h.borrower_email || "Unknown"}</span>
                <div className="text-xs text-muted-foreground mt-0.5 flex gap-2 flex-wrap">
                  {h.checked_out_date && <span>Out: {new Date(h.checked_out_date).toLocaleDateString()}</span>}
                  {h.returned_date && <span>Returned: {new Date(h.returned_date).toLocaleDateString()}</span>}
                  {h.status === "out" && <span className="text-amber-600 font-medium">Currently out</span>}
                  {h.status === "returned_late" && h.days_overdue > 0 && (
                    <span className="text-red-500 font-medium">{h.days_overdue}d late</span>
                  )}
                  {h.status === "returned_on_time" && <span className="text-green-600 font-medium">On time</span>}
                </div>

                {/* Existing review */}
                {review && (
                  <div className="mt-2 flex items-center gap-2">
                    <StarRating value={review.rating} readOnly size="w-4 h-4" />
                    {review.comment && (
                      <span className="text-xs text-muted-foreground italic truncate">"{review.comment}"</span>
                    )}
                  </div>
                )}

                {/* Leave review */}
                {canReview && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 gap-1.5 text-xs"
                    onClick={() => setReviewing(h)}
                  >
                    <Star className="w-3.5 h-3.5" /> Leave Review
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {reviewing && (
        <RateBorrowerModal
          borrowerEmail={reviewing.borrower_email}
          borrowerName={reviewing.borrower_name}
          bookId={reviewing.book_id}
          bookTitle={reviewing.book_title}
          lendingHistoryId={reviewing.id}
          onSaved={handleReviewSaved}
          onClose={() => setReviewing(null)}
        />
      )}
    </div>
  );
}