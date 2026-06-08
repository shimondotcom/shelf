import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { User } from "lucide-react";

export default function LendingHistoryList({ bookId }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.entities.LendingHistory.filter({ book_id: bookId }).then((h) => {
      setHistory(h.sort((a, b) => new Date(b.checked_out_date) - new Date(a.checked_out_date)));
      setLoading(false);
    });
  }, [bookId]);

  if (loading || history.length === 0) return null;

  return (
    <div className="mt-8">
      <h2 className="font-fraunces text-xl font-medium mb-4">Lending History</h2>
      <div className="space-y-3">
        {history.map((h) => (
          <div key={h.id} className="flex items-start gap-3 text-sm border-b border-border pb-3 last:border-0">
            <User className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <span className="font-medium">{h.borrower_name || h.borrower_email || "Unknown"}</span>
              <div className="text-xs text-muted-foreground mt-0.5 flex gap-2 flex-wrap">
                {h.checked_out_date && <span>Out: {new Date(h.checked_out_date).toLocaleDateString()}</span>}
                {h.returned_date && <span>Returned: {new Date(h.returned_date).toLocaleDateString()}</span>}
                {h.status === "out" && <span className="text-amber-600 font-medium">Currently out</span>}
                {h.status === "returned_late" && h.days_overdue > 0 && (
                  <span className="text-red-500 font-medium">{h.days_overdue}d late</span>
                )}
                {h.status === "returned_on_time" && <span className="text-green-600 font-medium">On time</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}