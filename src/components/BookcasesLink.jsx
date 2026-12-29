import { Link } from "react-router-dom";
import { ChevronRight, MapPinned } from "lucide-react";
import { t } from "@/i18n";

// The way from Browse to the map of public bookcases: books around the city, next to friends' books.
export default function BookcasesLink() {
  return (
    <Link to="/bookcases" className="mb-4 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <MapPinned className="w-5 h-5 shrink-0 text-primary" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium">{t("Street bookcases")}</span>
        <span className="block text-xs text-muted-foreground">{t("Take a book, leave a book. Free for everyone, all over Israel.")}</span>
      </span>
      <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground rtl:rotate-180" />
    </Link>
  );
}
