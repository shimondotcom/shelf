import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Book, CheckCircle, Clock } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { locale, t } from "@/i18n";
import { personName } from "@/lib/personName";

export default function NotificationsList({ userEmail, libraryId }) {
  const [lendingRequests, setLendingRequests] = useState([]);
  const [recentBorrows, setRecentBorrows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!libraryId) return;
    loadNotifications();
  }, [libraryId, userEmail]);

  const loadNotifications = async () => {
    setLoading(true);
    // Get all books in this library
    const allBooks = await api.entities.Book.filter({ library_id: libraryId });
    const bookIds = allBooks.map(b => b.id);

    // Get recent lending history (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const allHistory = await api.entities.LendingHistory.filter({ library_id: libraryId });
    const recent = allHistory.filter(h => {
      const checkoutDate = new Date(h.checked_out_date);
      return checkoutDate >= thirtyDaysAgo && h.borrower_email !== userEmail;
    }).slice(0, 10);

    setRecentBorrows(recent);
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (recentBorrows.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {recentBorrows.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-3 p-3 bg-card border border-border rounded-xl"
        >
          <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center shrink-0">
            <CheckCircle className="w-4 h-4 text-green-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">
              <span className="text-foreground">{personName(item.borrower_name, item.borrower_email)}</span>
              <span className="text-muted-foreground"> {t("borrowed")} </span>
              <span className="text-foreground">"{item.book_title}"</span>
            </p>
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {t("Borrowed {checkedOutDate}", { checkedOutDate: new Date(item.checked_out_date).toLocaleDateString(locale) })}
              </span>
              {item.due_date && (
                <span className="flex items-center gap-1">
                  <Book className="w-3 h-3" />
                  {t("Due {dueDate}", { dueDate: new Date(item.due_date).toLocaleDateString(locale) })}
                </span>
              )}
            </div>
          </div>
          <Link to={`/book/${item.book_id}`}>
            <Button variant="ghost" size="sm">{t("View")}</Button>
          </Link>
        </div>
      ))}
    </div>
  );
}