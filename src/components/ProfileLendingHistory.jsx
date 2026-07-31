import { useState, useEffect } from "react";
import { BookOpen, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Shows a user's lending activity split into books they borrowed and books
// they lent. Reads from LendingHistory (RLS already restricts to the user's
// own borrows + their libraries' loans), then splits by borrower_email.
export default function ProfileLendingHistory({ email }) {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    if (!email) return;
    base44.entities.LendingHistory.filter({})
      .then((h) => {
        h.sort(
          (a, b) =>
            new Date(b.checked_out_date || b.returned_date || 0) -
            new Date(a.checked_out_date || a.returned_date || 0)
        );
        setRecords(h);
      })
      .catch(() => setRecords([]));
  }, [email]);

  if (records === null) {
    return (
      <div className="text-sm text-muted-foreground py-4">
        Loading your lending history…
      </div>
    );
  }

  const myEmail = (email || "").toLowerCase();
  const borrowed = records.filter(
    (r) => (r.borrower_email || "").toLowerCase() === myEmail
  );
  const lent = records.filter(
    (r) => (r.borrower_email || "").toLowerCase() !== myEmail
  );

  const statusBadge = (h) => {
    if (h.status === "out") return "Currently out";
    if (h.status === "returned_late") return `${h.days_overdue || 1}d late`;
    if (h.status === "returned_on_time") return "On time";
    return "";
  };
  const statusColor = (h) =>
    h.status === "out"
      ? "text-amber-600"
      : h.status === "returned_late"
      ? "text-red-500"
      : "text-green-600";

  const Row = ({ h, lentByMe }) => (
    <div className="flex items-start gap-3 text-sm border-b border-border pb-3 last:border-0">
      <div className="flex items-center justify-center w-7 h-7 rounded-full bg-accent shrink-0 mt-0.5">
        {lentByMe ? (
          <ArrowUpRight className="w-3.5 h-3.5 text-primary" />
        ) : (
          <ArrowDownLeft className="w-3.5 h-3.5 text-primary" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <span className="font-medium truncate block">
          {h.book_title || "Untitled book"}
        </span>
        <div className="text-xs text-muted-foreground mt-0.5 flex gap-2 flex-wrap">
          {lentByMe ? (
            <span>to {h.borrower_name || h.borrower_email || "a borrower"}</span>
          ) : null}
          {h.checked_out_date && (
            <span>Out {new Date(h.checked_out_date).toLocaleDateString()}</span>
          )}
          {h.returned_date && (
            <span>
              Returned {new Date(h.returned_date).toLocaleDateString()}
            </span>
          )}
          <span className={`font-medium ${statusColor(h)}`}>
            {statusBadge(h)}
          </span>
        </div>
      </div>
    </div>
  );

  const Section = ({ title, count, items, lentByMe, emptyText }) => (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-fraunces text-lg font-medium">{title}</h2>
        {count > 0 && (
          <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
            {count}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground py-2">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {items.map((h) => (
            <Row key={h.id} h={h} lentByMe={lentByMe} />
          ))}
        </div>
      )}
    </div>
  );

  if (borrowed.length === 0 && lent.length === 0) {
    return (
      <div className="bg-card border border-border rounded-2xl p-6 text-center">
        <BookOpen className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">
          No lending history yet. Once you borrow or lend a book, it'll show up
          here.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-2xl p-6 space-y-8">
      <Section
        title="Books You Borrowed"
        count={borrowed.length}
        items={borrowed}
        lentByMe={false}
        emptyText="You haven't borrowed any books yet."
      />
      <Section
        title="Books You Lent"
        count={lent.length}
        items={lent}
        lentByMe={true}
        emptyText="You haven't lent any books yet."
      />
    </div>
  );
}