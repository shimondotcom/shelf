import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Library, Users, Clock, ArrowUpRight, AlertTriangle, CheckCircle, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";

const TABS = ["Overview", "Libraries", "Books", "Activity"];

export default function Admin() {
  const { user, isLoadingAuth } = useAuth();
  const [activeTab, setActiveTab] = useState("Overview");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ books: [], libraries: [], history: [], users: [] });

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!user) { base44.auth.redirectToLogin(window.location.href); return; }
    if (user.role !== "admin") return;
    load();
  }, [user, isLoadingAuth]);

  const load = async () => {
    setLoading(true);
    const [books, libraries, history] = await Promise.all([
      base44.entities.Book.list("-created_date", 500),
      base44.entities.Library.list("-created_date", 200),
      base44.entities.LendingHistory.list("-created_date", 200),
    ]);
    setData({ books, libraries, history });
    setLoading(false);
  };

  if (isLoadingAuth || loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (user?.role !== "admin") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-3">🔒</div>
          <p className="font-fraunces text-xl mb-2">Admin only</p>
          <Link to="/dashboard"><Button variant="outline">Back to Dashboard</Button></Link>
        </div>
      </div>
    );
  }

  const { books, libraries, history } = data;
  const available = books.filter(b => b.status === "available").length;
  const checkedOut = books.filter(b => b.status === "checked_out").length;
  const lateReturns = history.filter(h => h.status === "returned_late").length;
  const currentlyOut = history.filter(h => h.status === "out").length;

  // Unique borrowers
  const borrowers = [...new Set(history.map(h => h.borrower_email).filter(Boolean))];

  const stats = [
    { label: "Total Books", value: books.length, icon: BookOpen, color: "text-primary" },
    { label: "Libraries", value: libraries.length, icon: Library, color: "text-primary" },
    { label: "Unique Borrowers", value: borrowers.length, icon: Users, color: "text-blue-600" },
    { label: "Available", value: available, icon: CheckCircle, color: "text-green-600" },
    { label: "Currently Out", value: currentlyOut, icon: ArrowUpRight, color: "text-amber-600" },
    { label: "Late Returns", value: lateReturns, icon: AlertTriangle, color: "text-red-500" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
            <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">Admin</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={load} className="gap-1 text-muted-foreground">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
            <Link to="/dashboard">
              <Button variant="outline" size="sm">Dashboard</Button>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <h1 className="font-fraunces text-3xl font-medium mb-6">Admin Panel</h1>

        {/* Stats grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
          {stats.map((s) => (
            <div key={s.label} className="bg-card border border-border rounded-xl p-4 text-center">
              <s.icon className={`w-4 h-4 mx-auto mb-1 ${s.color}`} />
              <div className={`font-fraunces text-2xl font-medium ${s.color}`}>{s.value}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5 leading-tight">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border mb-6">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
                activeTab === tab
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Overview tab */}
        {activeTab === "Overview" && (
          <div className="space-y-6">
            <Section title="Recent Lending Activity">
              <Table
                headers={["Book", "Borrower", "Checked Out", "Due", "Status"]}
                rows={history.slice(0, 20).map(h => [
                  h.book_title || "—",
                  h.borrower_name || h.borrower_email || "—",
                  h.checked_out_date ? fmt(h.checked_out_date) : "—",
                  h.due_date ? fmt(h.due_date) : "—",
                  <StatusBadge status={h.status} />,
                ])}
                empty="No lending activity yet."
              />
            </Section>
          </div>
        )}

        {/* Libraries tab */}
        {activeTab === "Libraries" && (
          <Section title={`All Libraries (${libraries.length})`}>
            <Table
              headers={["Name", "Owner", "Address", "Created"]}
              rows={libraries.map(l => [
                <Link to={`/library/${l.id}`} className="text-primary hover:underline">{l.name}</Link>,
                l.owner_name || l.owner_email || "—",
                l.address || "—",
                fmt(l.created_date),
              ])}
              empty="No libraries yet."
            />
          </Section>
        )}

        {/* Books tab */}
        {activeTab === "Books" && (
          <Section title={`All Books (${books.length})`}>
            <Table
              headers={["Title", "Author", "Library", "Status", "Borrower", "Added"]}
              rows={books.map(b => {
                const lib = libraries.find(l => l.id === b.library_id);
                return [
                  <Link to={`/book/${b.id}`} className="text-primary hover:underline">{b.title}</Link>,
                  b.author || "—",
                  lib ? lib.name : "—",
                  <StatusBadge status={b.status} />,
                  b.borrower_name || b.borrower_email || "—",
                  fmt(b.created_date),
                ];
              })}
              empty="No books yet."
            />
          </Section>
        )}

        {/* Activity tab */}
        {activeTab === "Activity" && (
          <Section title={`All Lending History (${history.length})`}>
            <Table
              headers={["Book", "Borrower", "Email", "Checked Out", "Returned", "Status"]}
              rows={history.map(h => [
                h.book_title || "—",
                h.borrower_name || "—",
                h.borrower_email || "—",
                h.checked_out_date ? fmt(h.checked_out_date) : "—",
                h.returned_date ? fmt(h.returned_date) : "—",
                <StatusBadge status={h.status} />,
              ])}
              empty="No activity yet."
            />
          </Section>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h2 className="font-fraunces text-lg font-medium mb-3">{title}</h2>
      {children}
    </div>
  );
}

function Table({ headers, rows, empty }) {
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-sm py-8 text-center">{empty}</p>;
  }
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden overflow-x-auto">
      <table className="w-full text-sm min-w-[600px]">
        <thead>
          <tr className="border-b border-border bg-muted/40">
            {headers.map((h) => (
              <th key={h} className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-3 text-sm">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    available: { label: "Available", cls: "bg-green-100 text-green-700" },
    checked_out: { label: "Checked Out", cls: "bg-amber-100 text-amber-700" },
    pending: { label: "Pending", cls: "bg-blue-100 text-blue-700" },
    out: { label: "Out", cls: "bg-amber-100 text-amber-700" },
    returned_on_time: { label: "Returned", cls: "bg-green-100 text-green-700" },
    returned_late: { label: "Late Return", cls: "bg-red-100 text-red-700" },
  };
  const s = map[status] || { label: status, cls: "bg-muted text-muted-foreground" };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

function fmt(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString();
}