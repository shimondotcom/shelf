import { useState } from "react";
import { Star } from "lucide-react";
import { tn } from "@/i18n";

const StarIcon = ({ size, filled }) => (
  <Star
    className={`${size} transition-colors ${filled ? "fill-amber-400 text-amber-400" : "fill-transparent text-muted-foreground/40"}`}
  />
);

// Reusable star rating. Pass onChange to make it interactive, or readOnly to just show it.
export default function StarRating({ value = 0, onChange, size = "w-6 h-6", readOnly = false }) {
  const [hover, setHover] = useState(0);
  const display = hover || value;

  if (readOnly) {
    return (
      <div className="flex items-center gap-0.5" role="img" aria-label={tn(value, "{count} star", "{count} stars")}>
        {[1, 2, 3, 4, 5].map((star) => <StarIcon key={star} size={size} filled={star <= value} />)}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-label={tn(star, "{count} star", "{count} stars")}
          onClick={() => onChange?.(star)}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          className="cursor-pointer min-touch flex items-center justify-center"
        >
          <StarIcon size={size} filled={star <= display} />
        </button>
      ))}
    </div>
  );
}