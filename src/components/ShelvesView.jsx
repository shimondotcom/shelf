import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { placedShelves, sharedTown } from "@/lib/shelvesMap";
import AreaHint from "./AreaHint";
import NearMePrompt from "./NearMePrompt";
import ShelvesMap, { hasMap } from "./ShelvesMap";
import { t, tn } from "@/i18n";

// How many covers a shelf shows: rows of 4 on phones and 8 on computers.
const PHONE = { columns: 4, books: 12 };
const COMPUTER = { columns: 8, books: 16 };
const places = ({ columns, books }, count) => Math.ceil(Math.min(count, books) / columns) * columns;

function Cover({ book, onOpen }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(book)}
      aria-label={book.title}
      className={cn(
        "block w-full aspect-[2/3] overflow-hidden rounded-sm bg-accent shadow-md transition-transform hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        book.status !== "available" && "opacity-50",
      )}
    >
      {book.cover_image
        ? <img src={book.cover_image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        : <span className="flex h-full w-full items-center justify-center p-1 text-[10px] leading-tight text-muted-foreground"><bdi className="line-clamp-4">{book.title}</bdi></span>}
    </button>
  );
}

// `arrows` is what steps through the shelves, beside the name.
function Shelf({ shelf, arrows, onOpen, onSeeAll }) {
  const { books, ownerName, label, area } = shelf;
  const onPhone = places(PHONE, books.length);
  const onComputer = places(COMPUTER, books.length);
  const free = books.filter((b) => b.status === "available").length;
  return (
    <>
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 font-fraunces text-lg font-medium truncate">{t("{ownerName}'s shelf", { ownerName })}</h3>
        {arrows}
      </div>
      <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
        {label && <bdi>{label}</bdi>}
        {area && <span className="flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" /><bdi>{area}</bdi></span>}
        <span>{tn(books.length, "{count} book", "{count} books")}</span>
        {free < books.length && <span>{t("{count} available now", { count: free })}</span>}
      </p>
      <div className="grid grid-cols-4 md:grid-cols-8 gap-y-3">
        {Array.from({ length: onComputer }, (_, i) => (
          <div
            key={books[i]?.id || i}
            className={cn("flex items-end border-b-8 border-amber-800/70 px-1.5 dark:border-amber-900 md:px-2", i >= onPhone && "hidden md:flex")}
          >
            {books[i] && <Cover book={books[i]} onOpen={onOpen} />}
          </div>
        ))}
      </div>
      {books.length > PHONE.books && (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => onSeeAll(ownerName)}>
          {t("See all {count} books", { count: books.length })}
        </Button>
      )}
    </>
  );
}

// Friends' bookshelves, one at a time: swipe, use the arrows, or tap one on the map. The map is
// there when a friend has said where their books are.
export default function ShelvesView({ shelves, me, area, onOpen, onSeeAll, onAreaSaved }) {
  const [selected, setSelected] = useState(shelves[0].id);
  const [askArea, setAskArea] = useState(false);
  const track = useRef(null);
  const settle = useRef(null);
  const onMap = placedShelves(shelves);
  const town = sharedTown(onMap, me, area);

  useEffect(() => () => clearTimeout(settle.current), []);

  const go = (id) => {
    const slide = track.current.children[shelves.findIndex((s) => s.id === id)];
    const by = slide.getBoundingClientRect().left - track.current.getBoundingClientRect().left;
    track.current.scrollBy({ left: by, behavior: "smooth" });
    setSelected(id);
  };

  // Once a swipe has come to rest, the shelf in view is the one the map shows.
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const left = track.current.getBoundingClientRect().left;
      const away = [...track.current.children].map((c) => Math.abs(c.getBoundingClientRect().left - left));
      setSelected(shelves[away.indexOf(Math.min(...away))].id);
    }, 150);
  };

  const arrows = (i) => (
    <>
      <Button variant="ghost" size="icon" className="min-touch" disabled={i === 0} aria-label={t("Previous shelf")} onClick={() => go(shelves[i - 1].id)}>
        <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
      </Button>
      <span className="text-sm text-muted-foreground tabular-nums whitespace-nowrap">{t("{number} of {total}", { number: i + 1, total: shelves.length })}</span>
      <Button variant="ghost" size="icon" className="min-touch" disabled={i === shelves.length - 1} aria-label={t("Next shelf")} onClick={() => go(shelves[i + 1].id)}>
        <ChevronRight className="w-5 h-5 rtl:rotate-180" />
      </Button>
    </>
  );

  return (
    <div className="space-y-4">
      {hasMap && onMap.length > 0 && (
        <>
          {town && <AreaHint town={town} onSaved={onAreaSaved} />}
          <ShelvesMap shelves={onMap} me={me} selected={selected} onPick={go} className="h-56 md:h-96" />
          {!me && (askArea
            ? <NearMePrompt onSaved={async () => { await onAreaSaved(); setAskArea(false); }} />
            : (
              <button type="button" onClick={() => setAskArea(true)} className="text-sm text-primary underline underline-offset-2">
                {t("Put your own shelf on the map")}
              </button>
            ))}
        </>
      )}

      <div
        ref={track}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {shelves.map((shelf, i) => (
          <section key={shelf.id} className="w-full shrink-0 snap-start snap-always px-0.5 pt-1 pb-4">
            <Shelf shelf={shelf} arrows={shelves.length > 1 && arrows(i)} onOpen={onOpen} onSeeAll={onSeeAll} />
          </section>
        ))}
      </div>
    </div>
  );
}
