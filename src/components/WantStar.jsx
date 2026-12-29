import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

// The star that puts a book on someone's "Want to read" list. On a cover it goes beside the
// cover's own button, in a parent that is `relative`.
export default function WantStar({ title, on, onToggle, className }) {
  const label = on ? t("Remove from Want to read") : t("Add to Want to read");
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={`${label}: ${title}`}
      title={label}
      className={cn("group/star w-11 h-11 flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <span className="w-8 h-8 flex items-center justify-center rounded-full bg-black/70 text-white shadow-sm transition-transform group-hover/star:scale-110">
        <Star className={cn("w-4 h-4", on && "fill-amber-400 text-amber-400")} />
      </span>
    </button>
  );
}
