import { useState, useEffect } from "react";
import { BookOpen, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { api } from "@/api/client";
import { locale, t } from "@/i18n";

// Shows a user's lending activity split into books they borrowed and books
// they lent. Reads from LendingHistory (RLS already restricts to the user's
// own borrows + their libraries' loans), then splits by borrower_email.
export default function ProfileLendingHistory({ email }) {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    if (!email) return;
    api.entities.LendingHistory.filter({})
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
        {t("Loading your lending history…")}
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
    if (h.status === "out") return t("Currently out");
    if (h.status === "returned_late") return t("{daysOverdue}d late", { daysOverdue: h.days_overdue || 1 });
    if (h.status === "returned_on_time") return t("On time");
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
          {h.book_title || t("Untitled book")}
        </span>
        <div className="text-xs text-muted-foreground mt-0.5 flex gap-2 flex-wrap">
          {lentByMe ? (
            <span>{t("to {borrowerName}", { borrowerName: h.borrower_name || h.borrower_email || t("a borrower") })}</span>
          ) : null}
          {h.checked_out_date && (
            <span>{t("Out {checkedOutDate}", { checkedOutDate: new Date(h.checked_out_date).toLocaleDateString(locale) })}</span>
          )}
          {h.returned_date && (
            <span>
              {t("Returned {returnedDate}", { returnedDate: new Date(h.returned_date).toLocaleDateString(locale) })}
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
          {t("No lending history yet. Once you borrow or lend a book, it'll show up here.")}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-2xl p-6 space-y-8">
      <Section
        title={t("Books You Borrowed")}
        count={borrowed.length}
        items={borrowed}
        lentByMe={false}
        emptyText={t("You haven't borrowed any books yet.")}
      />
      <Section
        title={t("Books You Lent")}
        count={lent.length}
        items={lent}
        lentByMe={true}
        emptyText={t("You haven't lent any books yet.")}
      />
    </div>
  );
}