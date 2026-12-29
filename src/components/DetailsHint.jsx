import { Info } from "lucide-react";
import { t } from "@/i18n";

// On the cover of a book on someone else's shelf: says that tapping it opens the book's details,
// which people missed with only a Request button in sight (Shimon, December 2026).
export default function DetailsHint() {
  return (
    <span className="absolute bottom-2 start-2 flex max-w-[calc(100%-3.25rem)] items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white shadow-sm">
      <Info className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{t("Details")}</span>
    </span>
  );
}
