import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Search, ShieldCheck, X } from "lucide-react";
import BookDetailModal from "@/components/BookDetailModal";
import CheckoutModal from "@/components/CheckoutModal";
import { Button } from "@/components/ui/button";
import { useBackToClose } from "@/hooks/useBackToClose";
import { circleTitle, loadCircleBooks, plankLabel, shelfOf } from "@/lib/nearby";
import { useRemembered } from "@/lib/remembered";
import { cn } from "@/lib/utils";
import { t, tn } from "@/i18n";

const PAPER = ["#1f4c38", "#a4492d", "#2f4a6b", "#7a5a1e", "#5b3a57", "#3d6664"];
const plain = (s) => String(s || "").toLowerCase();

function Cover({ book, className }) {
  const [broken, setBroken] = useState(false);
  if (book.cover_image && !broken) return <img src={book.cover_image} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className={cn("w-full h-full object-cover", className)} />;
  // No picture: a plain cloth binding with the title on it.
  const color = PAPER[[...plain(book.title)].reduce((n, c) => n + c.charCodeAt(0), 0) % PAPER.length];
  return (
    <span style={{ backgroundColor: color }} className={cn("flex h-full w-full flex-col justify-between p-2 text-start text-[#fbf4e4]", className)}>
      <bdi className="font-fraunces text-xs font-medium leading-tight line-clamp-5">{book.title}</bdi>
      <bdi className="text-[10px] opacity-80 line-clamp-2">{book.author}</bdi>
    </span>
  );
}

function OnShelf({ book, picked, onPick }) {
  const lent = book.status !== "available";
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={picked}
      aria-label={[book.title, book.author, lent && t("Borrowed")].filter(Boolean).join(", ")}
      className={cn(
        "relative h-[8.25rem] w-[5.5rem] md:h-[10.5rem] md:w-28 shrink-0 snap-start overflow-hidden rounded-[3px] shadow-[2px_3px_6px_rgb(40_20_5/0.4)] transition-transform duration-200 origin-bottom hover:-translate-y-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold motion-reduce:transition-none",
        picked && "-translate-y-3 hover:-translate-y-3 ring-2 ring-marigold",
      )}
    >
      <Cover book={book} className={cn(lent && "opacity-50 saturate-50")} />
      <span aria-hidden="true" className="absolute inset-y-0 start-0 w-1.5 bg-gradient-to-r from-black/25 to-transparent rtl:bg-gradient-to-l" />
      {lent && <span className="absolute inset-x-1 bottom-1 rounded bg-black/65 px-1 py-0.5 text-center text-[10px] font-medium text-white">{t("Borrowed")}</span>}
    </button>
  );
}

// One person's books on one wooden plank, however many, to swipe through. A second plank with the same name
// looked like a second shelf (Shimon, 30 December 2026). A mouse can't swipe, so computers get arrows.
function Plank({ books, label, tags, picked, onPick }) {
  const row = useRef(null);
  const [more, setMore] = useState({ back: false, on: false });
  const look = () => {
    const el = row.current;
    const at = Math.abs(el.scrollLeft); // negative from right to left
    const now = { back: at > 4, on: at + el.clientWidth < el.scrollWidth - 4 };
    setMore((was) => (was.back === now.back && was.on === now.on ? was : now));
  };
  useEffect(() => {
    const seen = new ResizeObserver(look);
    seen.observe(row.current);
    look();
    return () => seen.disconnect();
  }, [books.length]);
  const go = (way) => {
    const el = row.current;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: way * (getComputedStyle(el).direction === "rtl" ? -1 : 1) * el.clientWidth * 0.8, behavior: smooth ? "smooth" : "auto" });
  };
  // Only for a mouse: with a keyboard, each book scrolls into view.
  const Arrow = ({ way, on, icon: Icon }) => (
    <button type="button" tabIndex={-1} aria-hidden="true" disabled={!on} onClick={() => go(way)} className="flex h-6 w-9 items-center justify-center rounded text-[#fbf0d9] transition-opacity hover:bg-black/20 disabled:opacity-35 disabled:hover:bg-transparent"><Icon className="h-5 w-5 rtl:rotate-180" /></button>
  );
  return (
    <li style={{ contentVisibility: "auto", containIntrinsicSize: "auto 190px" }}>
      <div ref={row} onScroll={look} className="flex items-end gap-2.5 overflow-x-auto snap-x scroll-ps-4 px-4 pt-5 [scrollbar-width:none] md:scroll-ps-8 md:px-8">
        {books.map((b) => <OnShelf key={b.id} book={b} picked={picked?.id === b.id} onPick={() => onPick(b)} />)}
      </div>
      <div className="relative h-7 bg-gradient-to-b from-[#c08a55] via-[#a06c3c] to-[#7d5029] shadow-[0_8px_12px_-6px_rgb(40_20_5/0.45)] dark:from-[#7d5a38] dark:via-[#654526] dark:to-[#4a3119]">
        <span className="absolute inset-y-0 start-4 end-4 flex items-center gap-2 md:start-8 md:end-32">
          <span className="shrink-0 rounded-[4px] border border-[#8a6a2c] bg-[#efd9a4] px-2 py-0.5 text-xs font-semibold text-[#4a3413] shadow-sm">
            <bdi>{label}</bdi> · {books.length}
          </span>
          {tags?.size > 0 && <span className="min-w-0 truncate text-xs text-[#fff6e3]">{[...tags].map((tag, i) => <Fragment key={tag}>{i > 0 && " · "}<bdi>{tag}</bdi></Fragment>)}</span>}
        </span>
        {(more.back || more.on) && (
          <span className="absolute end-8 top-1/2 hidden -translate-y-1/2 gap-1 md:flex">
            <Arrow way={-1} on={more.back} icon={ChevronLeft} />
            <Arrow way={1} on={more.on} icon={ChevronRight} />
          </span>
        )}
      </div>
    </li>
  );
}

// A neighborhood's shelves (functions/shared/nearby.ts), opened from its circle on the map: it grows out of
// the circle, with everyone's books on planks (Shimon, 30 December 2026: "really interactive and beautiful").
// `from` is where it was tapped, { x, y } in the window. `next` and `previous` are the circles around it.
export default function NeighborhoodShelf({ circle, from, previous, next, onGo, onClose }) {
  const box = useRef(null);
  useBackToClose(onClose);

  // It opens like a drop spreading from the circle.
  useEffect(() => {
    const el = box.current;
    el.focus();
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { left, top } = el.getBoundingClientRect();
    const at = `${from.x - left}px ${from.y - top}px`;
    el.animate([{ clipPath: `circle(24px at ${at})`, opacity: 0.6 }, { clipPath: `circle(150vmax at ${at})`, opacity: 1 }], { duration: 520, easing: "cubic-bezier(.3,.7,.2,1)" });
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-50 md:p-6 lg:p-10">
      <div className="absolute inset-0 hidden bg-black/40 md:block" onClick={onClose} />
      <section
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={circleTitle(circle)}
        className="relative mx-auto h-full max-w-5xl overflow-hidden bg-[#f3e9d6] outline-none dark:bg-[#1d1812] md:rounded-3xl md:shadow-2xl"
      >
        <Shelves key={circle.id} circle={circle} previous={previous} next={next} onGo={onGo} onClose={onClose} />
      </section>
    </div>,
    document.body,
  );
}

function Shelves({ circle, previous, next, onGo, onClose }) {
  // Friends' and groups' books came with the page; a neighborhood's are loaded when it's opened.
  const [books, setBooks] = useRemembered(`circle:${circle.id}`, circle.list || null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState(null);
  const [details, setDetails] = useState(null);
  const [borrowing, setBorrowing] = useState(null);
  const [query, setQuery] = useState("");
  const [part, setPart] = useState(circle.part || null); // only the friends, or one group

  const load = () => {
    if (circle.list) { setBooks(circle.list); return; }
    setFailed(false);
    loadCircleBooks(circle.id).then(setBooks).catch((e) => { console.error("Failed to load the neighborhood's books", e); setFailed(true); });
  };
  useEffect(load, [circle.id]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !details && !borrowing) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, details, borrowing]);

  const planks = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const found = (books || []).filter((b) => (!part || b.in?.includes(part)) && words.every((w) => plain(`${b.title} ${b.author}`).includes(w)));
    const shelves = new Map();
    for (const b of found) shelves.set(b.shelf, [...(shelves.get(b.shelf) || []), b]);
    return [...shelves.values()].map((all) => ({ key: all[0].id, books: all, label: plankLabel(all[0]), tags: all[0].tags }));
  }, [books, query, part]);
  const count = useMemo(() => {
    if (!part) return { shelves: circle.shelves.length, books: circle.books };
    const those = (books || []).filter((b) => b.in?.includes(part));
    return { shelves: new Set(those.map((b) => b.shelf)).size, books: those.length };
  }, [books, circle, part]);

  const asked = (updated) => {
    setBooks((all) => (all || []).map((b) => (b.id === updated.id ? { ...b, status: updated.status } : b)));
    setBorrowing(null);
    setPicked(null);
  };
  const Go = ({ to, icon: Icon, label }) => (
    <Button variant="ghost" size="icon" disabled={!to} onClick={() => onGo(to)} aria-label={label} title={to ? circleTitle(to) : undefined}><Icon className="rtl:rotate-180" /></Button>
  );

  return (
    <div className="flex h-full flex-col animate-in fade-in duration-300 motion-reduce:animate-none">
        <header className="shrink-0 bg-primary px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-primary-foreground md:px-8 md:pt-5">
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <h2 className="font-fraunces text-2xl font-medium leading-tight md:text-3xl"><bdi>{circleTitle(circle)}</bdi></h2>
              <p className="mt-0.5 text-sm opacity-85">
                {tn(count.shelves, "{count} shelf", "{count} shelves")} · {tn(count.books, "{count} book", "{count} books")}
                {circle.mine && circle.shelves.length > 1 && <> · {t("One of them is yours")}</>}
              </p>
            </div>
            <div className="-me-2 flex shrink-0 [&_button:hover]:bg-white/15 [&_button:hover]:text-inherit">
              <Go to={previous} icon={ChevronLeft} label={t("Previous neighborhood")} />
              <Go to={next} icon={ChevronRight} label={t("Next neighborhood")} />
              <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("Back to the map")}><X /></Button>
            </div>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-70" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPicked(null); }}
              placeholder={t("Title or author")}
              aria-label={t("Title or author")}
              className="h-10 w-full rounded-full border-0 bg-white/15 pe-4 ps-9 text-base text-inherit placeholder:text-inherit placeholder:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold md:max-w-sm md:text-sm"
            />
          </div>
          {circle.parts?.length > 1 && (
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
              {[{ id: null, title: t("Everyone") }, ...circle.parts].map((p) => (
                <button key={p.id || "all"} type="button" aria-pressed={part === p.id} onClick={() => { setPart(p.id); setPicked(null); }} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-marigold", part === p.id ? "bg-[#fbf4e4] text-[#1f4c38]" : "bg-white/15 hover:bg-white/25")}><bdi>{p.title}</bdi></button>
              ))}
            </div>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {!books && !failed && <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" /></div>}
          {failed && !books && (
            <div className="space-y-4 px-4 py-16 text-center">
              <p className="text-muted-foreground">{t("The books didn't load.")}</p>
              <Button variant="outline" onClick={load}>{t("Try again")}</Button>
            </div>
          )}
          {books && !planks.length && <p className="px-6 py-16 text-center text-muted-foreground">{query ? t("No books match your filters.") : t("No books here right now.")}</p>}
          <ul className="space-y-1 pt-1">
            {planks.map((p) => <Plank key={p.key} {...p} picked={picked} onPick={(b) => setPicked((was) => (was?.id === b.id ? null : b))} />)}
          </ul>
        </div>

        {picked && (
          <div className="shrink-0 border-t border-border bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgb(0_0_0/0.15)] animate-in slide-in-from-bottom-6 duration-200 motion-reduce:animate-none md:px-8">
            <div className="flex gap-3">
              <button type="button" onClick={() => setDetails(picked)} tabIndex={-1} aria-hidden="true" className="h-24 w-16 shrink-0 overflow-hidden rounded shadow"><Cover book={picked} /></button>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <p className="flex-1 font-fraunces text-lg font-medium leading-tight line-clamp-2"><bdi>{picked.title}</bdi></p>
                  <button type="button" onClick={() => setPicked(null)} aria-label={t("Close")} className="-m-2 p-2 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
                </div>
                {picked.author && <p className="truncate text-sm text-muted-foreground"><bdi>{picked.author}</bdi></p>}
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{shelfOf(picked)}</p>
                {picked.deposit && !picked.mine && picked.status === "available" && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />{t("Usually with a {amount} deposit", { amount: picked.deposit })}</p>}
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" onClick={() => setDetails(picked)} className={cn((picked.mine || picked.status !== "available") && "flex-1")}>{t("Details")}</Button>
              {!picked.mine && picked.status === "available" && <Button className="flex-1" onClick={() => setBorrowing(picked)}>{t("Ask to borrow")}</Button>}
            </div>
          </div>
        )}
      {details && <BookDetailModal book={details} onBorrow={details.mine ? null : (b) => { setDetails(null); setBorrowing(b); }} onClose={() => setDetails(null)} />}
      {borrowing && <CheckoutModal book={borrowing} groupId={borrowing.group_id} isOwner={false} onUpdated={asked} onClose={() => setBorrowing(null)} />}
    </div>
  );
}
