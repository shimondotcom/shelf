import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link } from "react-router-dom";
import { BookOpen, Library, ArrowUpRight, Clock } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function Analytics() {
  const [stats, setStats] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    const [books, libraries, history] = await Promise.all([
      base44.entities.Book.list(),
      base44.entities.Library.list(),
      base44.entities.LendingHistory.list('-created_date', 20),
    ]);

    const available = books.filter((b) => b.status === "available").length;
    const checkedOut = books.filter((b) => b.status === "checked_out").length;
    const totalReturns = history.filter((h) => h.status !== "out").length;
    const lateReturns = history.filter((h) => h.status === "returned_late").length;

    setStats({
      totalBooks: books.length,
      available,
      checkedOut,
      totalLibraries: libraries.length,
      totalReturns,
      lateReturns,
    });
    setRecentActivity(history.slice(0, 10));
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <span className="text-xs text-muted-foreground">Network Stats</span>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-4 py-8 md:py-12">
        <h1 className="font-fraunces text-3xl md:text-4xl font-medium mb-2">The Shelf Network</h1>
        <p className="text-muted-foreground mb-10">Live stats from the community lending library.</p>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* Stat cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-12">
              {[
                { label: "Books Registered", value: stats.totalBooks, icon: BookOpen, color: "text-primary" },
                { label: "Shelves", value: stats.totalLibraries, icon: Library, color: "text-primary" },
                { label: "Currently On Loan", value: stats.checkedOut, icon: ArrowUpRight, color: "text-amber-600" },
                { label: "Available Now", value: stats.available, icon: BookOpen, color: "text-green-600" },
                { label: "Total Returns", value: stats.totalReturns, icon: Clock, color: "text-blue-600" },
                { label: "Returned Late", value: stats.lateReturns, icon: Clock, color: "text-red-500" },
              ].map((s) => (
                <div key={s.label} className="bg-card border border-border rounded-xl p-5">
                  <s.icon className={`w-5 h-5 mb-2 ${s.color}`} />
                  <div className={`font-fraunces text-3xl font-medium ${s.color}`}>{s.value}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>

            {/* Recent activity */}
            {recentActivity.length > 0 && (
              <div>
                <h2 className="font-fraunces text-2xl font-medium mb-4">Recent Activity</h2>
                <div className="space-y-3">
                  {recentActivity.map((h) => (
                    <div key={h.id} className="flex items-start gap-3 bg-card border border-border rounded-xl p-4">
                      <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        h.status === "out" ? "bg-amber-400" :
                        h.status === "returned_late" ? "bg-red-400" : "bg-green-400"
                      }`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{h.book_title || "Unknown Book"}</p>
                        <p className="text-xs text-muted-foreground">
                          {h.status === "out"
                            ? `Borrowed by ${h.borrower_name || h.borrower_email || "someone"}`
                            : h.status === "returned_late"
                            ? `Returned ${h.days_overdue}d late by ${h.borrower_name || h.borrower_email || "someone"}`
                            : `Returned on time by ${h.borrower_name || h.borrower_email || "someone"}`}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0 hidden sm:block">
                        {h.checked_out_date ? new Date(h.checked_out_date).toLocaleDateString() : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {recentActivity.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <p className="text-4xl mb-3">📖</p>
                <p>No lending activity yet. Be the first to borrow a book!</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}