import { useState } from "react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { addDays, format } from "date-fns";
import { formatDate, rich, t } from "@/i18n";
import { personName } from "@/lib/personName";

// Lender extends the borrower's due date directly. The borrower gets an
// in-app notification and email via the extendLoan backend function.
export default function ExtendLoanModal({ book, onClose, onUpdated }) {
  const [extraDays, setExtraDays] = useState(7);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  if (!book) return null;

  const baseDate = book.due_date ? new Date(book.due_date) : new Date();
  const newDueDate = addDays(baseDate, extraDays);

  const handleExtend = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.functions.invoke("extendLoan", {
        book_id: book.id,
        new_due_date: format(newDueDate, "yyyy-MM-dd"),
        note: note.trim() || undefined,
      });
      if (res?.data?.error) throw new Error(res.data.error);
      onUpdated?.(res.data.book);
      onClose();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-md shadow-xl p-6 flex flex-col">
        <h3 className="font-medium text-lg mb-1">{t("Extend Lending Period")}</h3>
        <div className="window-body space-y-4">
          <p className="text-sm text-muted-foreground">
            {t("Give {borrowerName} more time with \"{title}\". They'll be notified.", { borrowerName: personName(book.borrower_name) || t("the borrower"), title: book.title })}
          </p>
          <div>
            <label className="text-xs text-muted-foreground mb-2 block">{t("Extra Days")}</label>
            <div className="flex gap-2">
              {[7, 14, 21, 30].map((days) => (
                <button
                  key={days}
                  onClick={() => setExtraDays(days)}
                  className={`flex-1 py-2 text-sm rounded-lg border ${
                    extraDays === days
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background border-border hover:bg-accent"
                  }`}
                >
                  +{days}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {rich("New due date: <0>{date}</0>", { date: formatDate(newDueDate, "MMMM d, yyyy") }, [<span className="font-medium text-foreground" />])}
              {book.due_date && <> {t("(was {date})", { date: formatDate(new Date(book.due_date), "MMM d") })}</>}
            </p>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-2 block">{t("Note to borrower (optional)")}</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("e.g. Take your time — no rush!")}
              className="w-full p-3 text-base md:text-sm border border-border rounded-lg resize-none bg-background"
              rows={3}
              maxLength={300}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex gap-2 pt-6 shrink-0">
          <Button variant="outline" onClick={onClose} disabled={saving} className="flex-1">
            {t("Cancel")}
          </Button>
          <Button
            onClick={handleExtend}
            disabled={saving}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? t("Extending...") : t("Extend Loan")}
          </Button>
        </div>
      </div>
    </div>
  );
}