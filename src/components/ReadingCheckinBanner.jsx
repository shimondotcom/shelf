import { useState } from "react";
import { BookMarked, ChevronRight } from "lucide-react";
import ReadingCheckinModal from "@/components/ReadingCheckinModal";
import { t } from "@/i18n";

// Stored timestamps may lack a timezone suffix — treat those as UTC.
function parseUTC(s) {
  if (!s) return null;
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
  return new Date(hasZone ? s : s + "Z");
}

const STALE_DAYS = 30;

// Returns "currently reading" books that haven't been checked in for STALE_DAYS.
export function getStalePersonalBooks(books) {
  const cutoff = Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000;
  return books.filter((b) => {
    if (b.status !== "personal") return false;
    const ref = parseUTC(b.personal_last_checkin || b.status_updated_at || b.updated_date);
    return ref && ref.getTime() < cutoff;
  });
}

// A dismissible prompt surfacing stale "currently reading" books, one at a time.
export default function ReadingCheckinBanner({ books, onUpdated }) {
  const [dismissedIds, setDismissedIds] = useState([]);
  const [activeBook, setActiveBook] = useState(null);

  const stale = getStalePersonalBooks(books).filter((b) => !dismissedIds.includes(b.id));
  if (stale.length === 0) return null;

  const book = stale[0];

  return (
    <>
      <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
          <BookMarked className="w-5 h-5 text-amber-700" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-amber-900">
            {t("Still reading \"{title}\"?", { title: book.title })}
          </p>
          <p className="text-xs text-amber-700">
            {stale.length > 1
              ? t("You have {count} books marked as reading for a while. Tap to check in.", { count: stale.length })
              : t("You marked this as reading a while ago — check in or make it available to borrow.")}
          </p>
        </div>
        <button
          onClick={() => setActiveBook(book)}
          className="shrink-0 inline-flex items-center gap-1 text-sm font-medium text-amber-800 hover:text-amber-900 min-touch px-2"
        >
          {t("Check in")} <ChevronRight className="w-4 h-4 rtl:rotate-180" />
        </button>
      </div>

      {activeBook && (
        <ReadingCheckinModal
          book={activeBook}
          onUpdated={(updated) => {
            setDismissedIds((prev) => [...prev, activeBook.id]);
            onUpdated?.(updated);
          }}
          onClose={() => {
            // Closing without acting hides this one for the session so it isn't nagging.
            setDismissedIds((prev) => [...prev, activeBook.id]);
            setActiveBook(null);
          }}
        />
      )}
    </>
  );
}