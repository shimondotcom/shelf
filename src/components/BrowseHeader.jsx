import { Link } from "react-router-dom";
import { BookOpen, MapPinned } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const SIDES = [
  { id: "books", to: "/dashboard?tab=browse", label: t("Books"), icon: BookOpen },
  { id: "shelves", to: "/bookcases", label: t("Shelves"), icon: MapPinned },
];

// The top of Browse: its two sides, the books friends share and the map of public bookcases.
// It's in the same place on both, so it doesn't move when switching.
export default function BrowseHeader({ side, title, className }) {
  return (
    <div className={cn("flex flex-col md:flex-row-reverse md:items-center md:justify-between gap-3", className)}>
      <nav aria-label={t("Browse")} className="grid grid-cols-2 rounded-xl bg-muted p-1 md:w-64">
        {SIDES.map(({ id, to, label, icon: Icon }) => (
          <Link
            key={id}
            to={to}
            aria-current={id === side ? "page" : undefined}
            className={cn(
              "h-10 md:h-9 flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              id === side ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className={cn("w-4 h-4", id === side && "text-primary")} />{label}
          </Link>
        ))}
      </nav>
      {title}
    </div>
  );
}
