import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, History, Star } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import EmptyNote from "@/components/EmptyNote";
import StarRating from "@/components/StarRating";
import RateBorrowerModal from "@/components/RateBorrowerModal";
import { parseDueDate } from "@/lib/loanDates";
import { formatDate, t } from "@/i18n";

const FIRST = 10;
const COLUMNS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9.5rem_15rem]";

// Books this person lent or borrowed that have come back, with the borrower's rating of
// the book and the lender's rating of the borrower. Change refreshKey to load again.
// `stacked` keeps the phone layout on wide screens, for narrow columns.
export default function PastLoans({ stacked = false, refreshKey = 0 }) {
  const [loans, setLoans] = useState(null);
  const [failed, setFailed] = useState(false);
  const [show, setShow] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [ratingLoan, setRatingLoan] = useState(null);
  const [error, setError] = useState(null);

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
    setError(null);
    patch(loan.id, { book_rating: rating });
    try {
      await api.functions.invoke("rateBook", { loan_id: loan.id, rating });
    } catch (e) {
      patch(loan.id, { book_rating: loan.book_rating });
      setError(e?.message || t("Something went wrong. Please try again."));
    }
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

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="rounded-xl overflow-hidden">
        <div className={`hidden ${stacked ? "" : "md:grid"} ${COLUMNS} gap-4 px-4 py-3 bg-muted/50 text-xs font-medium text-muted-foreground border-b border-border`}>
          <div>{t("Book")}</div>
          <div>{t("Lent or borrowed")}</div>
          <div>{t("Returned")}</div>
          <div>{t("Ratings")}</div>
        </div>
        {visible.map((loan) => (
          <LoanRow key={loan.id} loan={loan} stacked={stacked} onRateBook={rateBook} onRateBorrower={setRatingLoan} />
        ))}
      </div>

      {matching.length > visible.length && (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setExpanded(true)}>
          {t("Show all {count}", { count: matching.length })}
        </Button>
      )}

      {ratingLoan && (
        <RateBorrowerModal
          borrowerName={ratingLoan.person_name}
          bookTitle={ratingLoan.book_title}
          lendingHistoryId={ratingLoan.id}
          onSaved={(review) => { patch(ratingLoan.id, { borrower_rating: review.rating }); setRatingLoan(null); }}
          onClose={() => setRatingLoan(null)}
        />
      )}
    </div>
  );
}

function LoanRow({ loan, stacked, onRateBook, onRateBorrower }) {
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
              <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => onRateBorrower(loan)}>
                <Star className="w-3.5 h-3.5" /> {t("Rate Borrower")}
              </Button>
            )}
          </>
        ) : (
          <>
            <div>
              <span>{loan.book_rating ? t("Your rating of the book") : t("How was the book?")}</span>
              <div className="-ms-3 -my-2">
                <StarRating value={loan.book_rating || 0} onChange={(n) => onRateBook(loan, n)} size="w-5 h-5" />
              </div>
            </div>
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
