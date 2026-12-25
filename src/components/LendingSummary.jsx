import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, ChevronRight } from "lucide-react";
import { daysUntilDue, getDueStatusColor, getDueStatusText } from "@/lib/loanDates";
import { getBorrowed } from "@/lib/preload";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { cn } from "@/lib/utils";
import { t, tn } from "@/i18n";

const SOON = 3; // days

// The way from My shelf to the Lending page: what's out, and the book that needs attention
// first. `books` are your own.
export default function LendingSummary({ books, className }) {
  const [borrowed, setBorrowed] = useRemembered("borrowed", []);
  useEffect(() => {
    getBorrowed().then(setBorrowed).catch((e) => console.error("Failed to load borrowed books", e));
  }, [setBorrowed]);

  const lent = books.filter((b) => b.status === "checked_out");
  const due = [...lent, ...borrowed]
    .filter((b) => b.due_date && daysUntilDue(b.due_date) <= SOON)
    .sort((a, b) => daysUntilDue(a.due_date) - daysUntilDue(b.due_date));
  const overdue = due.filter((b) => daysUntilDue(b.due_date) < 0).length;

  const counts = [
    lent.length > 0 && t("{count} lent out", { count: lent.length }),
    borrowed.length > 0 && t("{count} borrowed", { count: borrowed.length }),
  ].filter(Boolean).join(" · ");
  const nothing = isRemembered("borrowed") ? t("Nothing on loan right now") : "";

  return (
    <Link
      to="/dashboard?tab=lending"
      className={cn("flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-accent/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <ArrowLeftRight className="w-5 h-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium">{t("Lending")}</span>
        <span className="block min-h-4 text-xs text-muted-foreground">{counts || nothing}</span>
      </span>
      {due.length > 0 && (
        <span className="flex flex-col items-end gap-1 min-w-0 max-w-[50%] shrink-0">
          {overdue < 2 && <span className="max-w-full truncate text-xs text-muted-foreground"><bdi>{due[0].title}</bdi></span>}
          <span className={cn("whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", getDueStatusColor(due[0].due_date))}>
            {overdue > 1 ? tn(overdue, "{count} book overdue", "{count} books overdue") : getDueStatusText(due[0].due_date)}
          </span>
        </span>
      )}
      <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
    </Link>
  );
}
