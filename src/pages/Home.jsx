import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight, ScanLine, Camera, Users, BellRing, QrCode, ListOrdered, Mail, Library,
  Lock, Check, BookOpen, Handshake, Undo2, Plus, ChevronDown, Menu, X, Github, Code, Server, Eye,
} from "lucide-react";
import SiteFooter from "@/components/SiteFooter";
import Logo from "@/components/brand/Logo";
import ShelfIllustration from "@/components/landing/ShelfIllustration";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/api/client";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

// Stored timestamps have no timezone suffix; they're UTC, so append "Z".
const parseUTC = (s) => {
  if (!s) return new Date();
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
  return new Date(hasZone ? s : s + "Z");
};

const REPO_URL = "https://github.com/shimondotcom/shelf";

const signIn = () => api.auth.redirectToLogin(window.location.origin + "/dashboard");

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5, ease: "easeOut" },
};

const STEPS = [
  {
    icon: Plus,
    title: "Put your books on Shelf",
    body: "Scan a barcode, search by title, or snap one photo of your bookcase and we'll pick out every book on it.",
  },
  {
    icon: Users,
    title: "Invite your people",
    body: "Friends, family, your book club, the office. Your shelf is private and only people you connect with can see it.",
  },
  {
    icon: Handshake,
    title: "Lend and borrow",
    body: "Friends tap “Borrow”, you approve, and you hand the book over. Shelf records who has it and when it's due.",
  },
  {
    icon: Undo2,
    title: "Get it back",
    body: "Shelf sends the reminders so you don't have to. Borrowers can ask for more time, and you get the book back.",
  },
];

const LOAN_STORY = [
  { when: "Mon", who: "Sam", text: "asked to borrow", book: "Piranesi", tag: "Request", tone: "bg-accent text-accent-foreground" },
  { when: "Mon", who: "You", text: "approved it, due back in 4 weeks", book: null, tag: "Approved", tone: "bg-primary text-primary-foreground" },
  { when: "3 wks", who: "Shelf", text: "reminded Sam it's due in 2 days", book: null, tag: "Reminder", tone: "bg-marigold text-ink" },
  { when: "4 wks", who: "Sam", text: "returned it and rated it ★★★★★", book: null, tag: "Returned", tone: "bg-secondary text-secondary-foreground" },
  { when: "4 wks", who: "Shelf", text: "told Jo, next on the waitlist, that it's free", book: null, tag: "Waitlist", tone: "bg-clay/15 text-clay" },
];

const FEATURES = [
  { icon: Camera, title: "Scan your whole shelf", body: "Photograph a bookcase and Shelf finds the titles. You don't have to type anything." },
  { icon: ScanLine, title: "Barcode scanner", body: "Point your phone at the ISBN and the book is added with its cover and author." },
  { icon: Lock, title: "Private by default", body: "Only friends you've connected with see your books. Share a public shelf link only if you want to." },
  { icon: BellRing, title: "Friendly reminders", body: "Borrowers get a note before the due date, on the day, and if it runs late. You don't have to ask." },
  { icon: ListOrdered, title: "Waitlists", body: "Someone already has it? Join the queue and you'll get an email when it's back." },
  { icon: Users, title: "Lending groups", body: "Book clubs, offices, buildings and classrooms can pool their books into one shared library." },
  { icon: Mail, title: "Lend to anyone", body: "Your friend isn't on Shelf? Lend to their email. They confirm with one tap, no account needed." },
  { icon: QrCode, title: "QR stickers", body: "Print stickers for the inside cover. Anyone who finds the book can scan it and see whose it is." },
  { icon: Library, title: "More than one shelf", body: "Keep separate shelves for home, the office, the holiday house or a little free library." },
];

// Keep in step with functions/shared/plans.ts (FREE_LIMITS, PRICES).
const PLANS = [
  {
    name: "Free",
    price: "$0",
    note: "for you and the friends you invite",
    items: [
      "Unlimited books, shelves and friends",
      "Due dates, reminders and waitlists",
      "Lend to people without an account",
      "Join as many lending groups as you like",
      "30 photo scans a month with Dewey 🤓",
      "Start 1 lending group of your own",
    ],
    cta: "Start your shelf",
  },
  {
    name: "Shelf Plus",
    price: "$4",
    note: "a month, or $36 a year",
    items: [
      "Everything in Free",
      "Unlimited photo scans with Dewey",
      "Start as many lending groups as you like",
      "Keeps Shelf running for everyone",
    ],
    cta: "Get Shelf Plus",
    featured: true,
  },
];

const FAQ = [
  { q: "How much does Shelf cost?", a: "Lending and borrowing are free. The free plan includes 30 photo scans a month with Dewey and one lending group you run. Shelf Plus ($4 a month or $36 a year) removes those limits on shelf.is and pays for hosting it. These plans are only for the hosted site: if you run your own copy of the open source code, it is free and unlimited. We don't sell your data." },
  { q: "Who can see my books?", a: "Only people you're connected with, and members of lending groups you join. You can also share a link to one of your shelves if you want to." },
  { q: "What if a book doesn't come back?", a: "Every loan has a due date. Shelf emails the borrower before it's due, on the day, and afterwards if it's late, so you never have to send the awkward message. You can always see who has what." },
  { q: "Can I lend to someone who isn't on Shelf?", a: "Yes. Enter their email when you lend the book. They get a short note to confirm, and the same reminders, without needing an account." },
  { q: "Is Shelf open source?", a: "Yes. All of Shelf's code is public on GitHub (github.com/shimondotcom/shelf) under the AGPL license. You can read it, suggest changes, or run your own copy." },
  { q: "Is this for e-books?", a: "No. Shelf is for the paper books on your shelves." },
  { q: "How do I add a lot of books quickly?", a: "Take a photo of a bookcase and Shelf picks out the titles for you. You can also scan barcodes one after another, or search by title." },
];

function SectionHeading({ eyebrow, title, sub, center = true }) {
  return (
    <motion.div {...fadeUp} className={cn("max-w-2xl mb-10 md:mb-14", center && "mx-auto text-center")}>
      {eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary mb-3">{eyebrow}</p>
      )}
      <h2 className="font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">{title}</h2>
      {sub && <p className="mt-4 text-muted-foreground text-base md:text-lg leading-relaxed">{sub}</p>}
    </motion.div>
  );
}

function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const links = [
    ["How it works", "#how"],
    ["Features", "#features"],
    ["Pricing", "#pricing"],
    ["Open source", "#open-source"],
    ["FAQ", "#faq"],
  ];
  return (
    <header className={cn(
      "sticky top-0 z-50 transition-colors",
      scrolled || open ? "bg-background/90 backdrop-blur-md border-b border-border" : "bg-transparent border-b border-transparent",
    )}>
      <div className="max-w-6xl mx-auto safe-x h-16 flex items-center justify-between gap-4">
        <Logo />
        <nav className="hidden lg:flex items-center gap-6 xl:gap-7 text-sm text-muted-foreground whitespace-nowrap">
          {links.map(([l, h]) => (
            <a key={h} href={h} className="hover:text-foreground transition-colors">{l}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Shelf on GitHub"
            className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <Github className="w-5 h-5" />
          </a>
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={signIn}>Sign in</Button>
          <Button size="sm" className="rounded-full px-4" onClick={signIn}>
            Start your shelf
          </Button>
          <button
            className="lg:hidden -mr-2 p-2 text-foreground min-touch flex items-center justify-center"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="lg:hidden border-t border-border bg-background safe-x pb-4">
          {links.map(([l, h]) => (
            <a key={h} href={h} onClick={() => setOpen(false)} className="block py-3 text-base font-medium border-b border-border/60">
              {l}
            </a>
          ))}
          <button onClick={signIn} className="block w-full text-left py-3 text-base font-medium">Sign in</button>
        </div>
      )}
    </header>
  );
}

function RecentBooks({ books, loading }) {
  if (!loading && books.length === 0) return null;
  const items = books.length ? books : Array.from({ length: 8 }).map((_, i) => ({ id: `s${i}`, skeleton: true }));
  // Duplicate for a seamless marquee.
  const loop = [...items, ...items];
  return (
    <section className="py-16 md:py-20 overflow-hidden">
      <div className="max-w-6xl mx-auto safe-x flex items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary mb-2">Live on Shelf</p>
          <h2 className="font-fraunces text-2xl md:text-3xl font-semibold">Just added to friends' shelves</h2>
        </div>
        <span className="hidden sm:inline-flex items-center gap-2 text-xs text-muted-foreground">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" /> updated live
        </span>
      </div>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-10 md:w-24 bg-gradient-to-r from-background to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 md:w-24 bg-gradient-to-l from-background to-transparent z-10" />
        <div className="flex gap-4 md:gap-6 w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none">
          {loop.map((book, i) => (
            <div key={`${book.id}-${i}`} className="w-28 md:w-36 shrink-0">
              <div className="relative aspect-[2/3] rounded-md overflow-hidden bg-muted shadow-md shadow-ink/10 ring-1 ring-black/5">
                {book.skeleton ? (
                  <div className="w-full h-full animate-pulse" />
                ) : book.cover_image ? (
                  <img src={book.cover_image} alt={book.title} loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-3 bg-primary text-primary-foreground text-center font-fraunces text-sm leading-tight">
                    {book.title}
                  </div>
                )}
                {!book.skeleton && book.status === "available" && (
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-card/95 px-1.5 py-0.5 text-[9px] font-semibold text-primary">Available</span>
                )}
              </div>
              {!book.skeleton && (
                <div className="mt-2">
                  <p className="text-xs font-medium leading-tight line-clamp-2">{book.title}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {formatDistanceToNow(parseUTC(book.created_date), { addSuffix: true })}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border">
      <button
        className="w-full flex items-center justify-between gap-4 py-5 text-left min-touch"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="font-fraunces text-lg md:text-xl font-medium">{q}</span>
        <ChevronDown className={cn("w-5 h-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100 pb-5" : "grid-rows-[0fr] opacity-0")}>
        <p className="overflow-hidden text-muted-foreground leading-relaxed">{a}</p>
      </div>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const CACHE_KEY = "shelf_recent_books";

  const getCached = () => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      return JSON.parse(raw).books || null;
    } catch { return null; }
  };

  const cached = getCached();
  const [recentBooks, setRecentBooks] = useState(() => cached || []);
  const [loadingBooks, setLoadingBooks] = useState(() => !cached);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.functions.invoke("getRecentBooks").then((res) => {
      if (res.data?.books) {
        setRecentBooks(res.data.books);
        localStorage.setItem(CACHE_KEY, JSON.stringify({ books: res.data.books, ts: Date.now() }));
      }
    }).catch(console.error).finally(() => setLoadingBooks(false));

    api.functions.invoke("getPlatformStats").then((res) => {
      if (res.data?.totalBooks != null) setStats(res.data);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated) navigate("/dashboard", { replace: true });
  }, [isAuthenticated, isLoadingAuth, navigate]);

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <Nav />

      {/* ───────────── Hero ───────────── */}
      <section className="relative">
        <div className="absolute inset-0 paper-grain opacity-70 pointer-events-none" />
        <div className="relative max-w-6xl mx-auto safe-x pt-10 md:pt-20 pb-24 md:pb-28 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-10 items-center">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground whitespace-nowrap">
                <BookOpen className="w-3.5 h-3.5 text-primary" />
                <span className="sm:hidden">A library for friends</span>
                <span className="hidden sm:inline">A lending library for you and your friends</span>
              </span>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-ink text-[#F3EBDD] px-3 py-1 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <Github className="w-3.5 h-3.5" />
                <span className="sm:hidden">Open source</span>
                <span className="hidden sm:inline">100% open source</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
            <h1 className="mt-5 font-fraunces text-[40px] leading-[1.08] sm:text-6xl md:text-[64px] font-semibold tracking-[-0.02em] text-balance">
              Your friends' books, <span className="text-primary">one tap away.</span>
            </h1>
            <p className="mt-6 text-lg md:text-xl text-muted-foreground leading-relaxed max-w-xl">
              Shelf lets you lend and borrow the paper books you already own, with your friends.
              Add your books in seconds and see what everyone has. Shelf keeps track of who has what and gets your books back.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Button size="lg" className="h-12 rounded-full px-7 text-base gap-2 shadow-lg shadow-primary/20" onClick={signIn}>
                Start your shelf <ArrowRight className="w-4 h-4" />
              </Button>
              <Button size="lg" variant="outline" className="h-12 rounded-full px-7 text-base bg-card" asChild>
                <a href="#how">See how it works</a>
              </Button>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-4 sm:gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {[["Free", "Free to start"], ["Private", "Private to your friends"], ["Open source", "Open source"]].map(([short, long]) => (
                <li key={long} className="flex items-center gap-1.5 whitespace-nowrap">
                  <Check className="w-4 h-4 text-primary" />
                  <span className="sm:hidden">{short}</span>
                  <span className="hidden sm:inline">{long}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          <div className="px-4 sm:px-8 lg:px-0">
            <ShelfIllustration />
          </div>
        </div>
      </section>

      {/* ───────────── Stats strip ───────────── */}
      {stats && stats.totalBooks > 0 && (
        <section className="border-y border-border bg-card">
          <div className="max-w-6xl mx-auto safe-x py-8 grid grid-cols-3 gap-4 text-center">
            {[
              [stats.totalBooks, "books on Shelf"],
              [stats.availableBooks, "ready to borrow"],
              ["5 min", "to set up your shelf"],
            ].map(([n, l]) => (
              <div key={l}>
                <p className="font-fraunces text-3xl md:text-5xl font-semibold text-primary tabular-nums">
                  {typeof n === "number" ? n.toLocaleString() : n}
                </p>
                <p className="mt-1 text-xs md:text-sm text-muted-foreground">{l}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ───────────── The why ───────────── */}
      <section className="max-w-4xl mx-auto safe-x py-20 md:py-28 text-center">
        <motion.p {...fadeUp} className="font-fraunces text-2xl md:text-4xl leading-snug font-medium text-balance">
          Between you and your friends there are <span className="text-primary">hundreds of great books</span> sitting on shelves.
          <span className="text-muted-foreground"> People don't lend them because nobody knows who owns what, and nobody likes asking for a book back.</span>
        </motion.p>
        <motion.p {...fadeUp} className="mt-6 text-muted-foreground text-lg">Shelf takes care of both.</motion.p>
      </section>

      {/* ───────────── How it works ───────────── */}
      <section id="how" className="scroll-mt-20 bg-secondary/60 border-y border-border py-20 md:py-28">
        <div className="max-w-6xl mx-auto safe-x">
          <SectionHeading
            eyebrow="How it works"
            title="From your bookcase to your friend's nightstand, and back"
            sub="It takes about five minutes to set up. After that you don't have to keep track of anything."
          />
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
            {STEPS.map((s, i) => (
              <motion.li
                key={s.title}
                {...fadeUp}
                transition={{ ...fadeUp.transition, delay: i * 0.08 }}
                className="relative rounded-2xl bg-card border border-border p-6"
              >
                <div className="flex items-center justify-between mb-5">
                  <span className="w-11 h-11 rounded-xl bg-accent text-accent-foreground flex items-center justify-center">
                    <s.icon className="w-5 h-5" />
                  </span>
                  <span className="font-fraunces text-4xl font-semibold text-border">{i + 1}</span>
                </div>
                <h3 className="font-fraunces text-xl font-semibold mb-2">{s.title}</h3>
                <p className="text-muted-foreground text-[15px] leading-relaxed">{s.body}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      {/* ───────────── Life of a loan ───────────── */}
      <section className="max-w-6xl mx-auto safe-x py-20 md:py-28 grid md:grid-cols-2 gap-12 md:gap-16 items-center">
        <div>
          <SectionHeading
            center={false}
            eyebrow="The life of a loan"
            title="No spreadsheets, and no awkward texts"
            sub="Every loan has a due date and a paper trail. Shelf sends the reminders, tells the next person in line when the book is back, and remembers who returns books on time."
          />
          <Button className="rounded-full h-11 px-6 gap-2 -mt-4" onClick={signIn}>
            Lend your first book <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
        <motion.ol {...fadeUp} className="relative rounded-3xl bg-card border border-border p-5 md:p-7 shadow-sm">
          <span className="absolute left-[38px] md:left-[46px] top-10 bottom-10 w-px bg-border" />
          {LOAN_STORY.map((e, i) => (
            <li key={i} className="relative flex gap-4 py-3">
              <span className={cn("relative z-10 shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-card", e.tone)}>
                {e.who[0]}
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", e.tone)}>{e.tag}</span>
                  <span className="text-[11px] text-muted-foreground">{e.when}</span>
                </div>
                <p className="text-[15px] leading-snug">
                  <span className="font-semibold">{e.who}</span> {e.text}
                  {e.book && <> <span className="font-fraunces italic">{e.book}</span></>}
                </p>
              </div>
            </li>
          ))}
        </motion.ol>
      </section>

      {/* ───────────── Features ───────────── */}
      <section id="features" className="scroll-mt-20 bg-ink text-[#F3EBDD] py-20 md:py-28">
        <div className="max-w-6xl mx-auto safe-x">
          <motion.div {...fadeUp} className="max-w-2xl mx-auto text-center mb-12 md:mb-16">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-marigold mb-3">Everything included</p>
            <h2 className="font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">
              Built for lending real books
            </h2>
            <p className="mt-4 text-[#F3EBDD]/70 text-lg">The tools a good little library would have, sized for your circle of friends.</p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-px rounded-3xl overflow-hidden bg-white/10 border border-white/10">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-ink p-6 md:p-8 hover:bg-white/[0.03] transition-colors sm:last:odd:col-span-2 lg:last:odd:col-span-1">
                <f.icon className="w-6 h-6 text-marigold mb-4" />
                <h3 className="font-fraunces text-xl font-semibold mb-2">{f.title}</h3>
                <p className="text-[15px] leading-relaxed text-[#F3EBDD]/70">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <RecentBooks books={recentBooks} loading={loadingBooks} />

      {/* ───────────── Pricing ───────────── */}
      <section id="pricing" className="scroll-mt-20 max-w-6xl mx-auto safe-x py-20 md:py-28">
        <SectionHeading
          eyebrow="Pricing"
          title="What does it cost?"
          sub="Plans for Shelf hosted at shelf.is. Lending and borrowing are free; Plus is for heavy photo scanning and running lots of groups. Running your own copy is free."
        />
        <motion.div {...fadeUp} className="max-w-4xl mx-auto grid md:grid-cols-2 gap-5">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={cn(
                "rounded-3xl p-8 md:p-10 flex flex-col",
                p.featured ? "bg-primary text-primary-foreground" : "border-2 border-border bg-card"
              )}
            >
              <p className="text-sm font-semibold uppercase tracking-[0.14em] opacity-80">{p.name}</p>
              <p className="mt-4 font-fraunces text-6xl font-semibold">{p.price}</p>
              <p className="mt-1 opacity-80">{p.note}</p>
              <ul className="mt-8 space-y-3.5 flex-1">
                {p.items.map((t) => (
                  <li key={t} className="flex items-start gap-3">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-accent flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-accent-foreground" />
                    </span>
                    <span className="text-[15px]">{t}</span>
                  </li>
                ))}
              </ul>
              <Button
                size="lg"
                variant={p.featured ? "secondary" : "default"}
                className="mt-8 h-12 rounded-full text-base gap-2"
                onClick={p.featured ? () => navigate("/plan") : signIn}
              >
                {p.cta} <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </motion.div>
        <motion.p {...fadeUp} className="max-w-2xl mx-auto mt-8 text-center text-muted-foreground">
          Prefer to run it yourself? Shelf is open source, so{" "}
          <a href="#open-source" className="underline underline-offset-4 hover:text-foreground">self-hosting your own copy</a>{" "}
          is free, with no limits and no plans. No ads either way, and we never sell your data.
        </motion.p>
      </section>

      {/* ───────────── Open source ───────────── */}
      <section id="open-source" className="scroll-mt-20 bg-ink text-[#F3EBDD] py-20 md:py-28">
        <div className="max-w-6xl mx-auto safe-x grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 items-center">
          <motion.div {...fadeUp}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-marigold mb-3">Open source</p>
            <h2 className="font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">
              Shelf is open source. Every line of it.
            </h2>
            <p className="mt-5 text-base md:text-lg leading-relaxed text-[#F3EBDD]/75 max-w-xl">
              Like a public library, Shelf belongs to the people who use it. All of the code is on GitHub
              under the AGPL license. Read it, suggest improvements, or run your own Shelf for your book club,
              school or neighbourhood.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Button size="lg" variant="secondary" className="h-12 rounded-full px-7 text-base gap-2" asChild>
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                  <Github className="w-4 h-4" /> View the code on GitHub
                </a>
              </Button>
              <Button size="lg" variant="outline" className="h-12 rounded-full px-7 text-base gap-2 bg-transparent border-[#F3EBDD]/30 text-[#F3EBDD] hover:bg-[#F3EBDD]/10 hover:text-[#F3EBDD]" asChild>
                <a href={`${REPO_URL}#set-up-your-own-copy`} target="_blank" rel="noopener noreferrer">
                  Run your own Shelf <ArrowRight className="w-4 h-4" />
                </a>
              </Button>
            </div>
          </motion.div>
          <motion.ul {...fadeUp} className="grid sm:grid-cols-3 lg:grid-cols-1 gap-4">
            {[
              { icon: Eye, title: "Nothing hidden", body: "See exactly what Shelf does with your books and your data." },
              { icon: Code, title: "Built with readers", body: "Spot a bug or want a feature? Open an issue or send a pull request." },
              { icon: Server, title: "Yours to keep", body: "Shelf can't be taken away. Anyone can host their own copy, free." },
            ].map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex sm:flex-col lg:flex-row gap-4 rounded-2xl border border-[#F3EBDD]/15 bg-[#F3EBDD]/5 p-5">
                <span className="w-10 h-10 rounded-xl bg-marigold/20 text-marigold flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div>
                  <p className="font-fraunces text-lg font-semibold">{title}</p>
                  <p className="mt-1 text-sm text-[#F3EBDD]/70 leading-relaxed">{body}</p>
                </div>
              </li>
            ))}
          </motion.ul>
        </div>
      </section>

      {/* ───────────── Manifesto line ───────────── */}
      <section className="bg-secondary/60 border-y border-border">
        <div className="max-w-3xl mx-auto safe-x py-16 md:py-20 text-center">
          <BookOpen className="w-7 h-7 mx-auto mb-5 text-marigold" />
          <p className="font-fraunces text-2xl md:text-3xl leading-snug font-medium text-balance">
            “A book on your shelf gets read once. A book on Shelf gets read by everyone you know.”
          </p>
        </div>
      </section>

      {/* ───────────── FAQ ───────────── */}
      <section id="faq" className="scroll-mt-20 max-w-3xl mx-auto safe-x py-20 md:py-28">
        <SectionHeading eyebrow="Questions" title="Good questions, short answers" />
        <div className="border-t border-border">
          {FAQ.map((f) => <FaqItem key={f.q} {...f} />)}
        </div>
      </section>

      {/* ───────────── Final CTA ───────────── */}
      <section className="safe-x pb-16 md:pb-24">
        <motion.div {...fadeUp} className="relative max-w-6xl mx-auto rounded-[32px] bg-primary text-primary-foreground overflow-hidden px-6 py-14 md:p-20 text-center">
          <div className="absolute inset-0 paper-grain opacity-30" />
          <div className="absolute -bottom-6 left-0 right-0 flex justify-center gap-1.5 opacity-25" aria-hidden="true">
            {[60, 84, 70, 96, 64, 88, 76, 92, 58, 80, 72, 90, 66].map((h, i) => (
              <span key={i} className="w-5 md:w-7 rounded-t-sm bg-primary-foreground" style={{ height: h }} />
            ))}
          </div>
          <div className="relative">
            <h2 className="font-fraunces text-3xl md:text-5xl font-semibold leading-tight text-balance">
              Your next favourite book is probably on a friend's shelf.
            </h2>
            <p className="mt-4 text-lg opacity-80 max-w-xl mx-auto">Set up your shelf in five minutes and invite the people whose taste you trust.</p>
            <Button size="lg" variant="secondary" className="mt-8 h-12 rounded-full px-8 text-base gap-2" onClick={signIn}>
              Start your shelf <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </motion.div>
      </section>

      <SiteFooter />
    </div>
  );
}
