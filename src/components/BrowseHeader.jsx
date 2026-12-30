import { Link } from "react-router-dom";
import { BookOpen, MapPinned } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const SIDES = [
  { id: "shelves", to: "/bookcases", label: t("Shelves"), icon: MapPinned },
  { id: "books", to: "/dashboard?tab=browse", label: t("Books"), icon: BookOpen },
];

// The top of Browse: its two sides, the map of shelves, which comes first, and the list of books.
// It's in the same place on both, so it doesn't move when switching, under the title on
// computers and on the side people read from: at the far end it was missed (Shimon, December 2026).
export default function BrowseHeader({ side, title, className }) {
  return (
    <div className={cn("flex flex-col md:flex-col-reverse gap-3", className)}>
      <nav aria-label={t("Browse")} className="grid grid-cols-2 rounded-xl bg-muted p-1 md:w-72">
        {SIDES.map(({ id, to, label, icon: Icon }) => (
          <Link
            key={id}
            to={to}
            aria-current={id === side ? "page" : undefined}
            className={cn(
              "h-10 flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
