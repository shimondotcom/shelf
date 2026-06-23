import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Book, CheckCircle, Clock, User } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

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
    const allBooks = await base44.entities.Book.filter({ library_id: libraryId });
    const bookIds = allBooks.map(b => b.id);

    // Get recent lending history (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const allHistory = await base44.entities.LendingHistory.filter({ library_id: libraryId });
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
    return (
      <div className="text-center py-12 border border-dashed border-border rounded-xl">
        <Book className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
        <p className="text-muted-foreground text-sm">No recent borrowing activity</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="font-fraunces text-lg font-medium mb-3">Recent Borrowing Activity</h3>
      {recentBorrows.map((item) => (
        <div
          key={item.id}
          className="flex items-start gap-3 p-4 bg-card border border-border rounded-xl"
        >
          <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center shrink-0">
            <CheckCircle className="w-5 h-5 text-green-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">
              <span className="text-foreground">{item.borrower_name || item.borrower_email}</span>
              <span className="text-muted-foreground"> borrowed </span>
              <span className="text-foreground">"{item.book_title}"</span>
            </p>
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Borrowed {new Date(item.checked_out_date).toLocaleDateString()}
              </span>
              {item.due_date && (
                <span className="flex items-center gap-1">
                  <Book className="w-3 h-3" />
                  Due {new Date(item.due_date).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>
          <Link to={`/book/${item.book_id}`}>
            <Button variant="ghost" size="sm">View</Button>
          </Link>
        </div>
      ))}
    </div>
  );
}