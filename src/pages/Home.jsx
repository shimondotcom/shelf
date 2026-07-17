import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteFooter from "@/components/SiteFooter";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { formatDistanceToNow } from "date-fns";

// Stored timestamps have no timezone suffix (e.g. "2026-06-24T15:21:49.852000").
// JS parses those as LOCAL time, which is wrong — they're UTC. Append "Z" so the
// browser interprets them correctly regardless of the viewer's timezone.
const parseUTC = (s) => {
  if (!s) return new Date();
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
  return new Date(hasZone ? s : s + "Z");
};

const statusConfig = {
  available: { dot: "bg-green-400", label: "Available", color: "text-green-600" },
  checked_out: { dot: "bg-amber-400", label: "Borrowed", color: "text-amber-600" },
  pending: { dot: "bg-blue-400", label: "Pending", color: "text-muted-foreground" },
};

export default function Home() {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const CACHE_KEY = "shelf_recent_books";

  // Cache-first: always return whatever we last saw, regardless of age.
  const getCached = () => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const { books } = JSON.parse(raw);
      return books || null;
    } catch { return null; }
  };

  const cached = getCached();
  const [recentBooks, setRecentBooks] = useState(() => cached || []);
  // Only show skeletons on the very first visit, when we have nothing cached yet.
  const [loadingBooks, setLoadingBooks] = useState(() => !cached);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    // Refresh quietly in the background; cached content stays on screen meanwhile.
    base44.functions.invoke('getRecentBooks').then(res => {
      if (res.data?.books) {
        setRecentBooks(res.data.books);
        localStorage.setItem(CACHE_KEY, JSON.stringify({ books: res.data.books, ts: Date.now() }));
      }
    }).catch(console.error).finally(() => setLoadingBooks(false));

    base44.functions.invoke('getPlatformStats').then(res => {
      if (res.data?.totalBooks != null) setStats(res.data);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    // Redirect authenticated users to dashboard
    if (!isLoadingAuth && isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, isLoadingAuth, navigate]);

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <Button
            size="sm"
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => base44.auth.redirectToLogin(window.location.href)}
          >
            Sign In
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <div className="max-w-3xl mx-auto px-4 pt-16 md:pt-28 pb-12 text-center">
        <h1 className="font-dm-serif text-4xl md:text-6xl text-foreground mb-4 leading-tight">
          Borrow books from <span className="text-primary">your friends</span>
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mb-10 font-light max-w-xl mx-auto">
          A private shelf for your circle. Lend and borrow the <span className="font-medium text-foreground">physical books</span> you already own with friends — and never lose track of who has what.
        </p>
        <Button
          size="lg"
          className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2 px-8"
          onClick={() => base44.auth.redirectToLogin(window.location.href)}
        >
          Get Started — it's free
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>

      {/* Recently Added */}
      {(loadingBooks || recentBooks.length > 0) && (
        <div className="max-w-5xl mx-auto px-4 pb-12">
          <h2 className="font-fraunces text-xl font-medium mb-5 text-center text-muted-foreground">
            Recently added to the network
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {loadingBooks && recentBooks.length === 0
              ? Array.from({ length: 6 }).map((_, i) => (
                  <div key={i}>
                    <div className="aspect-[2/3] rounded-lg bg-muted animate-pulse" />
                    <div className="mt-2 space-y-1.5">
                      <div className="h-3 rounded bg-muted animate-pulse" />
                      <div className="h-3 w-2/3 rounded bg-muted animate-pulse" />
                    </div>
                  </div>
                ))
              : recentBooks.map((book) => {
              const s = statusConfig[book.status] || statusConfig.available;
              return (
                <div key={book.id} className="group">
                  <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-accent shadow-sm">
                    {book.cover_image ? (
                      <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-2xl">📖</div>
                    )}
                    <div className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full border border-white shadow-sm ${s.dot}`} />
                  </div>
                  <div className="mt-2">
                    <p className="text-xs font-medium leading-tight line-clamp-2">{book.title}</p>
                    {book.author && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{book.author}</p>}
                    <p className="text-[10px] text-muted-foreground/70 mt-1">
                      Added {formatDistanceToNow(parseUTC(book.created_date), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}{/* end Recently Added */}

      {/* Feature cards */}
      <div className="max-w-3xl mx-auto px-4 pb-24">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: "👥", title: "Friends only", desc: "Your library is private by default — only the people you connect with can see your books." },
            { icon: "📖", title: "Real, physical books", desc: "Shelf is for the paper books on your shelves — not e-books. Lend a copy to a friend and get it back when they're done." },
            { icon: "🔔", title: "No more lost books", desc: "Shelf tracks due dates and sends automatic reminders — so you never have to awkwardly ask for your book back." },
          ].map((item) => (
            <div key={item.title} className="bg-card border border-border rounded-2xl p-5 text-left">
              <div className="text-2xl mb-3">{item.icon}</div>
              <h3 className="font-fraunces text-base font-medium mb-1.5">{item.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Platform stats — social proof */}
      {stats && stats.totalBooks > 0 && (
        <div className="border-t border-border bg-secondary/40">
          <div className="max-w-3xl mx-auto px-4 py-8 text-center">
            <p className="text-sm text-muted-foreground">
              Join a growing community sharing{" "}
              <span className="font-fraunces font-medium text-primary">
                {stats.totalBooks.toLocaleString()}
              </span>{" "}
              books on Shelf.
            </p>
          </div>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}