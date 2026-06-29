import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import StarRating from "@/components/StarRating";

// Shows a user's aggregated borrower reputation, based on reviews left about them.
export default function BorrowerScore({ email }) {
  const [reviews, setReviews] = useState(null);

  useEffect(() => {
    if (!email) return;
    base44.entities.Review.filter({ reviewee_email: email })
      .then(setReviews)
      .catch(() => setReviews([]));
  }, [email]);

  if (reviews === null) return null;
  if (reviews.length === 0) {
    return <p className="text-xs text-muted-foreground mt-0.5">No borrower reviews yet</p>;
  }

  const avg = reviews.reduce((s, r) => s + (r.rating || 0), 0) / reviews.length;
  const onTime = reviews.filter((r) => r.returned_on_time).length;

  return (
    <div className="flex items-center gap-2 mt-1">
      <StarRating value={Math.round(avg)} readOnly size="w-4 h-4" />
      <span className="text-xs text-muted-foreground">
        {avg.toFixed(1)} · {reviews.length} review{reviews.length !== 1 ? "s" : ""}
        {onTime === reviews.length && reviews.length > 0 && " · always on time"}
      </span>
    </div>
  );
}