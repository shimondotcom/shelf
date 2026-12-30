import { createPortal } from "react-dom";
import { X, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shelfOf } from "@/lib/nearby";
import { locale, t } from "@/i18n";

const statusLabel = { available: t("Available"), checked_out: t("Borrowed"), personal: t("Personal") };
const statusStyle = {
  available: "bg-green-50 border-green-300 text-green-700",
  checked_out: "bg-amber-50 border-amber-300 text-amber-700",
  personal: "bg-primary/10 border-primary/30 text-primary",
};

// The catalogue has "eng", "en" or "English".
const languageName = (code) => {
  if (!/^[a-z]{2,3}([-_][a-z]+)?$/i.test(code || "")) return code;
  try { return new Intl.DisplayNames([locale || "en"], { type: "language" }).of(code.replace("_", "-")); } catch { return code; }
};

export default function BookDetailModal({ book, star, onBorrow, onJoinWaitlist, onClose }) {
  if (!book) return null;

  const meta = [
    [t("Author"), book.author],
    [t("Published"), book.published_year],
    [t("Publisher"), book.publisher],
    [t("Pages"), book.pages],
    [t("Language"), languageName(book.language)],
    [t("Edition"), book.edition],
    [t("Binding"), book.binding],
    ["ISBN", book.isbn],
  ].filter(([, v]) => v !== undefined && v !== null && v !== "");

  // Nobody has seen this copy's ISBN, so which edition it is was worked out from the title and cover.
  const guessed = book.edition_guess && !!(book.isbn || book.publisher || book.published_year);

  return createPortal(
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92%] flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <h2 className="font-playfair text-lg font-medium pe-4 line-clamp-1"><bdi>{book.title}</bdi></h2>
          <div className="flex items-center shrink-0">
            {star}
            <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          <div className="flex gap-4">
            <div className="w-28 sm:w-32 shrink-0 aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm">
              {book.cover_image
                ? <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-4xl">📖</div>}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-playfair text-xl font-medium leading-tight"><bdi>{book.title}</bdi></h3>
              {book.author && <p className="text-sm text-muted-foreground mt-1"><bdi>{book.author}</bdi></p>}
              {book.ownerName && <p className="text-xs text-muted-foreground mt-2">{shelfOf(book)}</p>}
              <span className={`inline-block mt-3 text-xs font-medium px-2.5 py-1 rounded-full border ${statusStyle[book.status] || "bg-muted border-border text-muted-foreground"}`}>
                {statusLabel[book.status] || book.status}
              </span>
            </div>
          </div>

          {book.description && (
            <div className="mt-5">
              <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1.5">{t("Description")}</h4>
              <p className="text-sm leading-relaxed whitespace-pre-line">{book.description}</p>
            </div>
          )}

          {meta.length > 0 && (
            <div className="mt-5">
              <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">{t("Details")}</h4>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                {meta.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-sm break-words"><bdi>{value}</bdi></dd>
                  </div>
                ))}
              </dl>
              {guessed && <p className="mt-2 text-xs text-muted-foreground">{t("The edition is our best guess, so this copy may differ a little.")}</p>}
            </div>
          )}

          {Array.isArray(book.subjects) && book.subjects.length > 0 && (
            <div className="mt-5">
              <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">{t("Subjects")}</h4>
              <div className="flex flex-wrap gap-1.5">
                {book.subjects.map((s, i) => (
                  <span key={i} className="text-xs bg-accent text-accent-foreground px-2 py-0.5 rounded-full">{s}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        {onBorrow && book.status === "available" && (
          <div className="px-4 py-3 border-t border-border shrink-0">
            <Button
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => onBorrow(book)}
            >
              {t("Request to borrow")}
            </Button>
          </div>
        )}

        {onJoinWaitlist && book.status === "checked_out" && (
          <div className="px-4 py-3 border-t border-border shrink-0">
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => onJoinWaitlist(book)}
            >
              <Bell className="w-4 h-4" /> {t("Join waitlist")}
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}