import { useState } from "react";
import { Star } from "lucide-react";

// Reusable star rating. Read-only by default; pass onChange to make it interactive.
export default function StarRating({ value = 0, onChange, size = "w-6 h-6", readOnly = false }) {
  const [hover, setHover] = useState(0);
  const display = hover || value;

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readOnly}
          onClick={() => !readOnly && onChange?.(star)}
          onMouseEnter={() => !readOnly && setHover(star)}
          onMouseLeave={() => !readOnly && setHover(0)}
          className={readOnly ? "cursor-default" : "cursor-pointer min-touch flex items-center justify-center"}
        >
          <Star
            className={`${size} transition-colors ${
              star <= display ? "fill-amber-400 text-amber-400" : "fill-transparent text-muted-foreground/40"
            }`}
          />
        </button>
      ))}
    </div>
  );
}