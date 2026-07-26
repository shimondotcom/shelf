import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { format, addDays } from "date-fns";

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
      const res = await base44.functions.invoke("extendLoan", {
        book_id: book.id,
        new_due_date: format(newDueDate, "yyyy-MM-dd"),
        note: note.trim() || undefined,
      });
      if (res?.data?.error) throw new Error(res.data.error);
      onUpdated?.(res.data.book);
      onClose();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl p-6">
        <h3 className="font-medium text-lg mb-1">Extend Lending Period</h3>
        <p className="text-sm text-muted-foreground mb-4">
          Give {book.borrower_name || "the borrower"} more time with "{book.title}". They'll be notified.
        </p>

        <div className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground mb-2 block">Extra Days</label>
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
              New due date: <span className="font-medium text-foreground">{format(newDueDate, "MMMM d, yyyy")}</span>
              {book.due_date && <> (was {format(new Date(book.due_date), "MMM d")})</>}
            </p>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-2 block">Note to borrower (optional)</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Take your time — no rush!"
              className="w-full p-3 text-sm border border-border rounded-lg resize-none bg-background"
              rows={3}
              maxLength={300}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onClose} disabled={saving} className="flex-1">
              Cancel
            </Button>
            <Button
              onClick={handleExtend}
              disabled={saving}
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? "Extending..." : "Extend Loan"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}