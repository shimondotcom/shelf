import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import DetailsHint from "@/components/DetailsHint";
import { t } from "@/i18n";

// A book on someone else's shelf. Your own books use MyBookCard.
export default function BookCard({ book, onCheckout, onClick, onJoinWaitlist }) {
  const statusConfig = {
    available: { dot: "bg-green-400", label: t("Available"), pill: "bg-green-50 text-green-700 border-green-200" },
    checked_out: { dot: "bg-amber-400", label: t("Out on Loan"), pill: "bg-amber-50 text-amber-700 border-amber-200" },
    personal: { dot: "bg-slate-400", label: t("Currently Reading"), pill: "bg-slate-50 text-slate-600 border-slate-200" },
  };
  const status = statusConfig[book.status] || statusConfig.available;

  return (
    <div className="group relative bg-card border border-border rounded-xl overflow-hidden hover:shadow-md transition-shadow flex flex-col h-full">
      {/* Cover */}
      <button
        type="button"
        className="block w-full aspect-[2/3] bg-accent relative overflow-hidden"
        onClick={onClick}
        aria-label={`${t("Details")}: ${book.title}`}
      >
        {book.cover_image ? (
          <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
        )}
        {/* Status indicator dot */}
        <div className={`absolute top-2 end-2 w-2.5 h-2.5 rounded-full ${status.dot} border border-white shadow-sm`} />

        {/* Overlay on hover */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
        <DetailsHint />
      </button>

      {/* Info */}
      <div className="p-2.5 flex flex-col flex-1">
        {/* Fixed-height title block so cards with shorter titles still align their buttons */}
        <button type="button" onClick={onClick} className="block w-full text-start text-foreground hover:text-primary transition-colors">
          <p className="text-xs font-medium leading-tight line-clamp-2 min-h-[2rem]"><bdi>{book.title}</bdi></p>
        </button>
        {book.author && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1"><bdi>{book.author}</bdi></p>}
        <span className={`inline-block mt-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded border ${status.pill} self-start`}>
          {status.label}
        </span>

        {/* Borrow button for non-owners */}
        {book.status === "available" && (
          <div className="mt-auto pt-2">
            <Button
              size="sm"
              className="w-full h-8 text-xs font-medium"
              onClick={(e) => { e.stopPropagation(); onCheckout?.(); }}
            >
              {t("Borrow")}
            </Button>
          </div>
        )}

        {/* Waitlist button for non-owners when the book is out on loan */}
        {book.status === "checked_out" && onJoinWaitlist && (
          <div className="mt-auto pt-2">
            <Button
              size="sm"
              variant="outline"
              className="w-full h-8 text-xs font-medium gap-1.5"
              onClick={(e) => { e.stopPropagation(); onJoinWaitlist(); }}
            >
              <Bell className="w-3.5 h-3.5" /> {t("Join Waitlist")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}