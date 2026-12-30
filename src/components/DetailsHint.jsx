import { Info } from "lucide-react";
import { t } from "@/i18n";

const PILL = "flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white shadow-sm";

// On the cover of a book: says that its details can be opened, which people missed with only a
// Request button in sight (Shimon, December 2026). On someone else's shelf the whole cover opens them.
export default function DetailsHint() {
  return (
    <span className={`absolute bottom-2 start-2 max-w-[calc(100%-3.25rem)] ${PILL}`}>
      <Info className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{t("Details")}</span>
    </span>
  );
}

// On your own shelf the cover lends the book, so there it's a button of its own. The padding
// makes it easier to hit with a thumb. `raised` keeps it above the "Reading now" strip.
export function DetailsButton({ title, raised, onClick }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex aspect-[2/3] items-end">
      <button
        type="button"
        onClick={onClick}
        aria-label={`${t("Details")}: ${title}`}
        className={`group pointer-events-auto max-w-full p-2 pe-3 pt-3 focus:outline-none ${raised ? "mb-7" : ""}`}
      >
        <span className={`${PILL} group-hover:bg-black/85 group-focus-visible:ring-2 group-focus-visible:ring-ring`}>
          <Info className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{t("Details")}</span>
        </span>
      </button>
    </div>
  );
}
