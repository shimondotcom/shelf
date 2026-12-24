import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, History, Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import EmptyNote from "@/components/EmptyNote";
import StarRating from "@/components/StarRating";
import { parseDueDate } from "@/lib/loanDates";
import { formatDate, t } from "@/i18n";

const FIRST = 10;
const COLUMNS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9.5rem_15rem]";

// Books this person lent or borrowed that have come back, with the borrower's rating of
// the book and what the two people thought of each other. Change refreshKey to load again.
// `stacked` keeps the phone layout on wide screens, for narrow columns.
export default function PastLoans({ stacked = false, refreshKey = 0 }) {
  const [loans, setLoans] = useState(null);
  const [failed, setFailed] = useState(false);
  const [show, setShow] = useState("all");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let current = true;
    api.functions.invoke("getLendingHistory", {})
      .then((res) => { if (current) { setLoans(res.data.loans); setFailed(false); } })
      .catch((e) => { console.error("Failed to load past loans", e); if (current) setFailed(true); });
    return () => { current = false; };
  }, [refreshKey]);

  const patch = (id, changes) =>
    setLoans((prev) => prev.map((l) => (l.id === id ? { ...l, ...changes } : l)));

  const rateBook = async (loan, rating) => {
    await api.functions.invoke("rateBook", { loan_id: loan.id, rating });
    patch(loan.id, { book_rating: rating });
  };

  // Each side of a loan rates the other.
  const ratePerson = async (loan, rating) => {
    const about = loan.role === "lender" ? "borrower" : "lender";
    await api.functions.invoke("submitReview", { lending_history_id: loan.id, about, rating });
    patch(loan.id, { [`${about}_rating`]: rating });
  };

  if (!loans) {
    return failed ? (
      <p className="text-sm text-muted-foreground">{t("Couldn't load your past loans. Please refresh the page.")}</p>
    ) : (
      <div className="flex justify-center py-6">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (loans.length === 0) {
    return <EmptyNote icon={History}>{t("Books you lend or borrow show up here once they're returned.")}</EmptyNote>;
  }

  const lentCount = loans.filter((l) => l.role === "lender").length;
  const mixed = lentCount > 0 && lentCount < loans.length;
  const matching = mixed && show !== "all" ? loans.filter((l) => l.role === show) : loans;
  const visible = expanded ? matching : matching.slice(0, FIRST);
  const filters = [["all", t("All")], ["lender", t("Lent")], ["borrower", t("Borrowed by me")]];

  return (
    <div className="space-y-3">
      {mixed && (
        <div className="flex gap-1.5">
          {filters.map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={show === key ? "secondary" : "ghost"}
              aria-pressed={show === key}
              onClick={() => { setShow(key); setExpanded(false); }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}

      <div className="rounded-xl overflow-hidden">
        <div className={`hidden ${stacked ? "" : "md:grid"} ${COLUMNS} gap-4 px-4 py-3 bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border`}>
          <div>{t("Book")}</div>
          <div>{t("Lent or borrowed")}</div>
          <div>{t("Returned")}</div>
          <div>{t("Ratings")}</div>
        </div>
        {visible.map((loan) => (
          <LoanRow key={loan.id} loan={loan} stacked={stacked} onRateBook={rateBook} onRatePerson={ratePerson} />
        ))}
      </div>

      {matching.length > visible.length && (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setExpanded(true)}>
          {t("Show all {count}", { count: matching.length })}
        </Button>
      )}
    </div>
  );
}

function LoanRow({ loan, stacked, onRateBook, onRatePerson }) {
  const lent = loan.role === "lender";
  const cell = stacked ? "ps-[52px]" : "ps-[52px] md:ps-0";
  const Arrow = lent ? ArrowUpRight : ArrowDownLeft;
  const name = loan.person_name || t("Unknown");
  const title = <bdi>{loan.book_title || t("Untitled book")}</bdi>;

  return (
    <div className={`grid ${stacked ? "" : COLUMNS} gap-x-4 gap-y-2 px-4 py-3 bg-card border-b border-border last:border-0 items-center`}>
      <div className="flex items-center gap-3 min-w-0">
        {loan.cover_image ? (
          <img src={loan.cover_image} alt="" loading="lazy" className="w-10 h-14 rounded object-cover shrink-0" />
        ) : (
          <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
        )}
        <div className="min-w-0">
          <p className="font-medium text-sm leading-snug line-clamp-2">
            {loan.book_id ? <Link to={`/book/${loan.book_id}`} className="hover:underline">{title}</Link> : title}
          </p>
          {loan.author && <p className="text-xs text-muted-foreground truncate"><bdi>{loan.author}</bdi></p>}
        </div>
      </div>

      <div className={`${cell} flex items-center gap-1.5 text-sm min-w-0`}>
        <Arrow className="w-3.5 h-3.5 text-muted-foreground shrink-0 rtl:-scale-x-100" />
        <span className="truncate">{lent ? t("Lent to {name}", { name }) : t("Borrowed from {name}", { name })}</span>
      </div>

      <div className={`${cell} text-sm flex flex-wrap items-baseline gap-x-2 ${stacked ? "" : "md:block"}`}>
        {loan.returned_date && <span className="block">{formatDate(parseDueDate(loan.returned_date), "MMM d, yyyy")}</span>}
        <span className={`text-xs font-medium ${loan.days_late ? "text-red-500" : "text-green-600"}`}>
          {loan.days_late ? t("{daysOverdue}d late", { daysOverdue: loan.days_late }) : t("On time")}
        </span>
      </div>

      <div className={`${cell} space-y-1 text-xs text-muted-foreground`}>
        {lent ? (
          <>
            {loan.book_rating && <Rating label={t("The book")} value={loan.book_rating} />}
            {loan.borrower_rating ? (
              <Rating label={t("The borrower")} value={loan.borrower_rating} />
            ) : (
              <RatingInput label={t("Rate Borrower")} onSave={(n) => onRatePerson(loan, n)} />
            )}
            {loan.lender_rating && <Rating label={t("You as a lender")} value={loan.lender_rating} />}
          </>
        ) : (
          <>
            {loan.book_rating ? (
              <Rating label={t("Your rating of the book")} value={loan.book_rating} />
            ) : (
              <RatingInput label={t("How was the book?")} onSave={(n) => onRateBook(loan, n)} />
            )}
            {loan.lender_rating ? (
              <Rating label={t("The lender")} value={loan.lender_rating} />
            ) : (
              <RatingInput label={t("Rate the lender")} onSave={(n) => onRatePerson(loan, n)} />
            )}
            {loan.borrower_rating && <Rating label={t("You as a borrower")} value={loan.borrower_rating} />}
          </>
        )}
      </div>
    </div>
  );
}

const Rating = ({ label, value }) => (
  <div className="flex items-center gap-2">
    <span>{label}</span>
    <StarRating value={Math.round(value)} readOnly size="w-3.5 h-3.5" />
  </div>
);

// Pick the stars, then submit. A submitted rating can't be changed here, and the other
// person is told about theirs, so a stray tap shouldn't be enough to send one.
function RatingInput({ label, onSave }) {
  const [rating, setRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(rating);
    } catch (e) {
      setError(e?.message || t("Something went wrong. Please try again."));
      setSaving(false);
    }
  };

  return (
    <div role="group" aria-label={label}>
      <span>{label}</span>
      <div className="-ms-3 -my-2">
        <StarRating value={rating} onChange={saving ? undefined : setRating} size="w-5 h-5" />
      </div>
      {rating > 0 && (
        <Button size="sm" className="mt-1 h-8 text-xs" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t("Submit Rating")}
        </Button>
      )}
      {error && <p role="alert" className="mt-1 text-destructive">{error}</p>}
    </div>
  );
}
