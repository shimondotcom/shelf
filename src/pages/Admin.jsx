import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link } from "react-router-dom";
import { BookOpen, Library, Users, Clock, ArrowUpRight, RefreshCw, UserCheck, TrendingUp, TrendingDown } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import EmailTemplateEditor from "@/components/admin/EmailTemplateEditor";
import WeeklyActivity from "@/components/admin/WeeklyActivity";
import SortableUserTable from "@/components/admin/SortableUserTable";
import LanguageToggle from "@/components/LanguageToggle";
import { locale, t, tn } from "@/i18n";

const TABS = ["Overview", "Users", "Libraries", "Books", "Activity", "Communications"];
const TAB_LABELS = {
  Overview: t("Overview"), Users: t("Users"), Libraries: t("Libraries"),
  Books: t("Books"), Activity: t("Activity"), Communications: t("Communications"),
};

export default function Admin() {
  const { user, isLoadingAuth } = useAuth();
  const [activeTab, setActiveTab] = useState("Overview");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ books: [], libraries: [], history: [], users: [], connections: [] });

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!user) { api.auth.redirectToLogin(window.location.href); return; }
    if (user.role !== "admin") return;
    load();
  }, [user, isLoadingAuth]);

  const load = async () => {
    setLoading(true);
    const [books, libraries, history, users, connections] = await Promise.all([
      api.entities.Book.list("-created_date", 5000),
      api.entities.Library.list("-created_date", 1000),
      api.entities.LendingHistory.list("-created_date", 1000),
      api.entities.User.list("-created_date", 1000),
      api.entities.Connection.filter({}, "-created_date", 5000),
    ]);
    setData({ books, libraries, history, users, connections });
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
          <p className="font-fraunces text-xl mb-2">{t("Admin only")}</p>
          <Link to="/dashboard"><Button variant="outline">{t("Back to Dashboard")}</Button></Link>
        </div>
      </div>
    );
  }

  const { books, libraries, history, users, connections } = data;
  const available = books.filter(b => b.status === "available").length;
  const checkedOut = books.filter(b => b.status === "checked_out").length;
  const lateReturns = history.filter(h => h.status === "returned_late").length;
  // Derive currently-out from both history AND live book status, so active loans
  // always show even if a history record was never written.
  const currentlyOut = Math.max(
    history.filter(h => h.status === "out").length,
    checkedOut
  );
  // Total books ever lent = all history records (each record is one loan event).
  const totalLent = history.length;
  const acceptedConnections = connections.filter(c => c.status === "accepted").length;

  const stats = [
    { label: t("Total Users"), value: users.length, icon: Users, color: "text-primary" },
    { label: t("Libraries"), value: libraries.length, icon: Library, color: "text-primary" },
    { label: t("Total Books"), value: books.length, icon: BookOpen, color: "text-primary" },
    { label: t("Connections"), value: acceptedConnections, icon: UserCheck, color: "text-blue-600" },
    { label: t("Books Lent"), value: totalLent, icon: ArrowUpRight, color: "text-amber-600" },
    { label: t("Currently Out"), value: currentlyOut, icon: Clock, color: "text-amber-600" },
  ];

  // Per-user stats for Users tab
  const usersWithStats = users.map(u => {
    const userLibs = libraries.filter(l => l.owner_email === u.email);
    const userBooks = books.filter(b => userLibs.some(l => l.id === b.library_id));
    const emailLower = (u.email || "").toLowerCase();
    const userConnections = connections.filter(c =>
      ((c.requester_email || "").toLowerCase() === emailLower || (c.recipient_email || "").toLowerCase() === emailLower) && c.status === "accepted"
    );
    return { ...u, libCount: userLibs.length, bookCount: userBooks.length, friendCount: userConnections.length };
  });

  // Engagement stats derived from the per-user rollup
  const DAY_MS = 24 * 60 * 60 * 1000;
  const isRecent = (d, days = 7) => d && Date.now() - new Date(d).getTime() < days * DAY_MS;
  const newUsersThisWeek = users.filter(u => isRecent(u.created_date)).length;
  const usersWithBooks = usersWithStats.filter(u => u.bookCount > 0).length;
  const usersWithFriends = usersWithStats.filter(u => u.friendCount > 0).length;
  const usersWithLibrary = usersWithStats.filter(u => u.libCount > 0).length;

  // Network growth: connections grouped by week
  const networkGrowthData = buildWeeklyGrowth(connections, users, books);
  // Books added per day (last 30 days)
  const dailyBooksData = buildDailyBooks(books, 30);
  // Period-over-period book growth percentages
  const bookGrowth = buildPeriodGrowth(books);

  // Recent lending activity merged from history records AND live checked-out books,
  // so currently-out loans always appear even without a matching history record.
  const lendingRows = buildLendingActivity(history, books, libraries);

  return (
    <div className="min-h-screen bg-background">
      <nav className="md:hidden border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
            <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">{t("Admin")}</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={load} className="gap-1 text-muted-foreground">
              <RefreshCw className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{t("Refresh")}</span>
            </Button>
            <Link to="/dashboard">
              <Button variant="outline" size="sm">{t("Dashboard")}</Button>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 py-6 md:py-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h1 className="font-fraunces text-2xl md:text-3xl font-semibold">{t("Admin")}</h1>
          <Button variant="outline" size="sm" onClick={load} className="hidden md:inline-flex gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> {t("Refresh")}
          </Button>
        </div>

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
        <div className="flex gap-1.5 mb-6 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 h-9 rounded-full text-sm font-medium transition-colors whitespace-nowrap border ${
                activeTab === tab
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>

        {/* Overview tab — network insights + lending activity */}
        {activeTab === "Overview" && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <StatCard label={t("New Users This Week")} value={newUsersThisWeek} color="text-green-600" />
              <StatCard label={t("Users With a Library")} value={`${usersWithLibrary}/${users.length}`} color="text-primary" />
              <StatCard label={t("Users Who Added Books")} value={`${usersWithBooks}/${users.length}`} color="text-primary" />
              <StatCard label={t("Users With Friends")} value={`${usersWithFriends}/${users.length}`} color="text-blue-600" />
            </div>

            <Section title={t("This Week's Activity")}>
              <WeeklyActivity books={books} users={users} libraries={libraries} />
            </Section>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard label={t("Total Connection Requests")} value={connections.length} color="text-primary" />
              <StatCard label={t("Accepted Connections")} value={acceptedConnections} color="text-green-600" />
              <StatCard label={t("Pending Requests")} value={connections.filter(c => c.status === "pending").length} color="text-amber-600" />
            </div>

            {/* Book growth percentage cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <GrowthCard
                label={t("Books Added This Week")}
                value={bookGrowth.thisWeek}
                pct={bookGrowth.wow}
                compareLabel={t("vs {lastWeek} last week", { lastWeek: bookGrowth.lastWeek })}
              />
              <GrowthCard
                label={t("Books Added This Month")}
                value={bookGrowth.thisMonth}
                pct={bookGrowth.mom}
                compareLabel={t("vs {lastMonth} last month", { lastMonth: bookGrowth.lastMonth })}
              />
            </div>

            <Section title={t("User & Book Growth Over Time")}>
              <div className="bg-card border border-border rounded-xl p-4">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={networkGrowthData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Area type="monotone" dataKey="totalUsers" name={t("Total Users")} stroke="hsl(var(--primary))" fill="hsl(var(--accent))" strokeWidth={2} />
                    <Area type="monotone" dataKey="totalBooks" name={t("Total Books")} stroke="hsl(var(--marigold))" fill="hsl(var(--marigold) / 0.2)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Section>

            <Section title={t("Books Added Per Day (Last 30 Days)")}>
              <div className="bg-card border border-border rounded-xl p-4">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={dailyBooksData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} tickLine={false} interval={3} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="books" name={t("Books Added")} fill="hsl(var(--marigold))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Section>

            <Section title={t("New Connections Per Week")}>
              <div className="bg-card border border-border rounded-xl p-4">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={networkGrowthData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Bar dataKey="newConnections" name={t("New Connections")} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Section>

            <Section title={t("Recent Lending Activity")}>
              <Table
                headers={[t("Book"), t("Borrower"), t("Lender"), t("Checked Out"), t("Due"), t("Status")]}
                rows={lendingRows.slice(0, 20).map(r => [
                  r.book_title,
                  r.borrower,
                  r.lender,
                  r.checked_out ? fmt(r.checked_out) : "—",
                  r.due ? fmt(r.due) : "—",
                  <StatusBadge status={r.status} />,
                ])}
                empty={t("No lending activity yet.")}
              />
            </Section>

            <Section title={t("All Users ({count})", { count: usersWithStats.length })}>
              <SortableUserTable users={usersWithStats} />
            </Section>
          </div>
        )}

        {/* Users tab */}
        {activeTab === "Users" && (
          <Section title={t("All Users ({count})", { count: users.length })}>
            <Table
              headers={[t("Name"), t("Email"), t("Library"), t("Books"), t("Friends"), t("Joined")]}
              rows={usersWithStats.map(u => [
                u.full_name || "—",
                u.email,
                u.libCount > 0 ? tn(u.libCount, "{count} library", "{count} libraries") : <span className="text-muted-foreground text-xs">{t("No library")}</span>,
                <span className={u.bookCount > 0 ? "font-medium text-primary" : "text-muted-foreground"}>{u.bookCount}</span>,
                <span className={u.friendCount > 0 ? "font-medium text-blue-600" : "text-muted-foreground"}>{u.friendCount}</span>,
                <span className="whitespace-nowrap">
                  {fmt(u.created_date)}
                  {isRecent(u.created_date) && <span className="ms-1.5 px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-medium">{t("New")}</span>}
                </span>,
              ])}
              empty={t("No users yet.")}
            />
          </Section>
        )}

        {/* Libraries tab */}
        {activeTab === "Libraries" && (
          <Section title={t("All Libraries ({count})", { count: libraries.length })}>
            <Table
              headers={[t("Name"), t("Owner"), t("Address"), t("Created")]}
              rows={libraries.map(l => [
                <Link to={`/library/${l.id}`} className="text-primary hover:underline">{l.name}</Link>,
                l.owner_name || l.owner_email || "—",
                l.address || "—",
                fmt(l.created_date),
              ])}
              empty={t("No libraries yet.")}
            />
          </Section>
        )}

        {/* Books tab */}
        {activeTab === "Books" && (
          <Section title={t("All Books ({count})", { count: books.length })}>
            <Table
              headers={[t("Title"), t("Author"), t("Added By"), t("Library"), t("Status"), t("Borrower"), t("Added")]}
              rows={books.map(b => {
                const lib = libraries.find(l => l.id === b.library_id);
                const ownerEmail = b.owner_email || lib?.owner_email;
                const owner = users.find(u => u.email === ownerEmail);
                return [
                  <Link to={`/book/${b.id}`} className="text-primary hover:underline">{b.title}</Link>,
                  b.author || "—",
                  owner?.full_name || ownerEmail || "—",
                  lib ? lib.name : "—",
                  <StatusBadge status={b.status} />,
                  b.borrower_name || b.borrower_email || "—",
                  <span className="whitespace-nowrap">
                    {fmt(b.created_date)}
                    {isRecent(b.created_date) && <span className="ms-1.5 px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-medium">{t("New")}</span>}
                  </span>,
                ];
              })}
              empty={t("No books yet.")}
            />
          </Section>
        )}

        {/* Communications tab */}
        {activeTab === "Communications" && (
          <EmailTemplateEditor />
        )}

        {/* Activity tab */}
        {activeTab === "Activity" && (
          <Section title={t("All Lending History ({count})", { count: history.length })}>
            <Table
              headers={[t("Book"), t("Borrower"), t("Email"), t("Checked Out"), t("Returned"), t("Status")]}
              rows={history.map(h => [
                h.book_title || "—",
                h.borrower_name || "—",
                h.borrower_email || "—",
                h.checked_out_date ? fmt(h.checked_out_date) : "—",
                h.returned_date ? fmt(h.returned_date) : "—",
                <StatusBadge status={h.status} />,
              ])}
              empty={t("No activity yet.")}
            />
          </Section>
        )}
      </div>
    </div>
  );
}

// Build weekly cumulative user + connection + book data
function buildWeeklyGrowth(connections, users, books = []) {
  const allDated = [
    ...users.map(u => ({ date: u.created_date, type: "user" })),
    ...connections.filter(c => c.status === "accepted").map(c => ({ date: c.created_date, type: "connection" })),
    ...books.map(b => ({ date: b.created_date, type: "book" })),
  ].filter(d => d.date);

  if (!allDated.length) return [];

  const sorted = allDated.sort((a, b) => new Date(a.date) - new Date(b.date));
  const start = new Date(sorted[0].date);
  const end = new Date();

  // Group by week
  const weeks = {};
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
    const key = d.toLocaleDateString(locale || "en-US", { month: "short", day: "numeric" });
    weeks[key] = { week: key, newUsers: 0, newConnections: 0, newBooks: 0, date: new Date(d) };
  }

  for (const item of allDated) {
    const itemDate = new Date(item.date);
    // Find the week bucket this belongs to
    let bestKey = null;
    for (const [key, val] of Object.entries(weeks)) {
      const weekEnd = new Date(val.date);
      weekEnd.setDate(weekEnd.getDate() + 7);
      if (itemDate >= val.date && itemDate < weekEnd) { bestKey = key; break; }
    }
    if (bestKey) {
      if (item.type === "user") weeks[bestKey].newUsers++;
      else if (item.type === "book") weeks[bestKey].newBooks++;
      else weeks[bestKey].newConnections++;
    }
  }

  // Compute cumulative totals
  let cumUsers = 0;
  let cumBooks = 0;
  return Object.values(weeks).map(w => {
    cumUsers += w.newUsers;
    cumBooks += w.newBooks;
    return { week: w.week, totalUsers: cumUsers, totalBooks: cumBooks, newConnections: w.newConnections, newBooks: w.newBooks };
  });
}

// Merge lending activity from history records and live checked-out books.
// History records carry full lifecycle (out / returned). Any checked-out book
// without a matching "out" history row is added so active loans never disappear.
function buildLendingActivity(history, books, libraries) {
  const libOwner = (libId) => {
    const lib = libraries.find(l => l.id === libId);
    return lib ? (lib.owner_name || lib.owner_email || "—") : "—";
  };

  const rows = history.map(h => ({
    book_id: h.book_id,
    book_title: h.book_title || "—",
    borrower: h.borrower_name || h.borrower_email || "—",
    lender: libOwner(h.library_id),
    checked_out: h.checked_out_date,
    due: h.due_date,
    status: h.status,
    sortDate: h.checked_out_date || h.created_date,
  }));

  const historyOutIds = new Set(history.filter(h => h.status === "out").map(h => h.book_id));
  for (const b of books) {
    if (b.status === "checked_out" && !historyOutIds.has(b.id)) {
      rows.push({
        book_id: b.id,
        book_title: b.title || "—",
        borrower: b.borrower_name || b.borrower_email || "—",
        lender: b.owner_name || libOwner(b.library_id),
        checked_out: b.checked_out_date,
        due: b.due_date,
        status: "out",
        sortDate: b.checked_out_date || b.status_updated_at || b.created_date,
      });
    }
  }

  return rows.sort((a, b) => new Date(b.sortDate || 0) - new Date(a.sortDate || 0));
}

// Build books added per day for the last N days
function buildDailyBooks(books, days = 30) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets = {};
  const order = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toLocaleDateString(locale || "en-US", { month: "short", day: "numeric" });
    buckets[key] = { day: key, books: 0 };
    order.push(key);
  }
  for (const b of books) {
    if (!b.created_date) continue;
    const d = new Date(b.created_date);
    d.setHours(0, 0, 0, 0);
    const key = d.toLocaleDateString(locale || "en-US", { month: "short", day: "numeric" });
    if (buckets[key]) buckets[key].books++;
  }
  return order.map(k => buckets[k]);
}

// Count records created within a date range
function countInRange(records, start, end) {
  return records.filter(r => {
    if (!r.created_date) return false;
    const d = new Date(r.created_date);
    return d >= start && d < end;
  }).length;
}

function pctChange(current, previous) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

// Week-over-week and month-over-month new-book growth
function buildPeriodGrowth(books) {
  const now = new Date();
  const day = 24 * 60 * 60 * 1000;

  const weekStart = new Date(now.getTime() - 7 * day);
  const prevWeekStart = new Date(now.getTime() - 14 * day);
  const thisWeek = countInRange(books, weekStart, now);
  const lastWeek = countInRange(books, prevWeekStart, weekStart);

  const monthStart = new Date(now.getTime() - 30 * day);
  const prevMonthStart = new Date(now.getTime() - 60 * day);
  const thisMonth = countInRange(books, monthStart, now);
  const lastMonth = countInRange(books, prevMonthStart, monthStart);

  return {
    thisWeek, lastWeek, wow: pctChange(thisWeek, lastWeek),
    thisMonth, lastMonth, mom: pctChange(thisMonth, lastMonth),
  };
}

function GrowthCard({ label, value, pct, compareLabel }) {
  const up = pct >= 0;
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="text-sm text-muted-foreground mb-1">{label}</div>
      <div className="flex items-end gap-3">
        <div className="font-fraunces text-3xl font-medium text-primary">{value}</div>
        <div className={`flex items-center gap-1 text-sm font-medium mb-1 ${up ? "text-green-600" : "text-red-500"}`}>
          {up ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          {up ? "+" : ""}{pct}%
        </div>
      </div>
      <div className="text-xs text-muted-foreground mt-1">{compareLabel}</div>
    </div>
  );
}

function StatCard({ label, value, color }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 text-center">
      <div className={`font-fraunces text-3xl font-medium ${color}`}>{value}</div>
      <div className="text-sm text-muted-foreground mt-1">{label}</div>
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
              <th key={h} className="text-start px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{h}</th>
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
    available: { label: t("Available"), cls: "bg-green-100 text-green-700" },
    checked_out: { label: t("Checked Out"), cls: "bg-amber-100 text-amber-700" },
    pending: { label: t("Pending"), cls: "bg-blue-100 text-blue-700" },
    out: { label: t("Out"), cls: "bg-amber-100 text-amber-700" },
    returned_on_time: { label: t("Returned"), cls: "bg-green-100 text-green-700" },
    returned_late: { label: t("Late Return"), cls: "bg-red-100 text-red-700" },
  };
  const s = map[status] || { label: status, cls: "bg-muted text-muted-foreground" };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

function fmt(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString(locale);
}