import { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import ResponsiveSelect from "@/components/ResponsiveSelect";
import { useIsMobile } from "@/hooks/use-mobile";
import { t } from "@/i18n";

export const SORT_OPTIONS = [
  { value: "recent", label: t("Recently added") },
  { value: "title", label: t("Title (A–Z)") },
  { value: "author", label: t("Author (A–Z)") },
  { value: "year_new", label: t("Newest published") },
  { value: "year_old", label: t("Oldest published") },
];

// Fewer books than this fit on a screen or two, so searching them would only be clutter.
export const SEARCH_FROM = 12;

// Derive a unique, sorted list of genres from a book list
export function getGenres(books) {
  const set = new Set();
  for (const b of books) {
    (b.subjects || []).forEach((s) => s && set.add(s));
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

// Lower case and without accents, so "garcia" finds "García".
const searchable = (text) => (text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Filter + sort a list of books based on the current controls
export function applyBookFilters(books, { query, genre, sort }) {
  let result = [...books];

  // Every word has to appear, in the title or the author, so "sapiens harari" works.
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (words.length) {
    result = result.filter((b) => {
      const text = searchable(`${b.title || ""} ${b.author || ""}`);
      return words.every((word) => text.includes(word));
    });
  }

  if (genre && genre !== "all") {
    result = result.filter((b) => (b.subjects || []).includes(genre));
  }

  const yearNum = (b) => parseInt(b.published_year, 10) || 0;
  switch (sort) {
    case "title":
      result.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
      break;
    case "author":
      result.sort((a, b) => (a.author || "").localeCompare(b.author || ""));
      break;
    case "year_new":
      result.sort((a, b) => yearNum(b) - yearNum(a));
      break;
    case "year_old":
      result.sort((a, b) => yearNum(a) - yearNum(b));
      break;
    case "recent":
    default:
      result.sort((a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0));
      break;
  }

  return result;
}

// The search box. On phones, scrolling the results puts the keyboard away: iPhones otherwise
// slide the page under it, taking the search box off the screen.
function SearchBox({ query, onQueryChange }) {
  const input = useRef(null);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (!typing) return;
    let startY = null;
    const onStart = (e) => { startY = input.current?.contains(e.target) ? null : e.touches[0].clientY; };
    const onMove = (e) => {
      if (startY !== null && Math.abs(e.touches[0].clientY - startY) > 10) input.current?.blur();
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
    };
  }, [typing]);

  return (
    <form
      role="search"
      className="relative flex-1 min-w-0 md:min-w-48"
      onSubmit={(e) => { e.preventDefault(); input.current?.blur(); }}
    >
      <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <Input
        ref={input}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        placeholder={t("Search by title or author...")}
        aria-label={t("Search by title or author...")}
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        className="ps-9 pe-11 bg-background"
      />
      {query && (
        <button
          type="button"
          onClick={() => { onQueryChange(""); input.current?.focus(); }}
          aria-label={t("Clear search")}
          className="absolute end-0 inset-y-0 w-11 flex items-center justify-center text-muted-foreground"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </form>
  );
}

// Phones: one button that opens the filters, with a dot while any of them hides books.
function FilterDrawer({ filters }) {
  const narrowed = filters.some((f) => f.narrows && f.value !== f.options[0].value);
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="outline" size="icon" className="min-touch relative shrink-0" aria-label={t("Filters")}>
          <SlidersHorizontal className="w-4 h-4" />
          {narrowed && <span className="absolute top-2 end-2 w-2 h-2 rounded-full bg-primary" />}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="safe-bottom" aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>{t("Filters")}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 space-y-4">
          {filters.map((f) => (
            <label key={f.name} className="block text-sm text-muted-foreground">
              {f.name}
              <select
                value={f.value}
                onChange={(e) => f.onChange(e.target.value)}
                className="mt-1 block w-full rounded-md border border-input bg-background px-3 text-base text-foreground"
              >
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        <DrawerFooter>
          <DrawerClose asChild><Button className="min-touch">{t("Done")}</Button></DrawerClose>
          {narrowed && (
            <Button
              variant="ghost"
              className="min-touch"
              onClick={() => filters.filter((f) => f.narrows).forEach((f) => f.onChange(f.options[0].value))}
            >
              {t("Clear filters")}
            </Button>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

// `lender` ({ value, onChange, names }) adds a filter by owner, and `near` ({ value, onChange }) one
// for what's nearby, for lists of other people's books. Without `onSortChange` the list keeps its
// own order.
export default function BookFilterBar({ query, onQueryChange, genre, onGenreChange, sort, onSortChange, genres, lender, near }) {
  const isMobile = useIsMobile();
  const top = useRef(null);

  const filters = [
    genres.length > 0 && {
      name: t("Genre"),
      label: t("Filter by genre"),
      narrows: true,
      value: genre,
      onChange: onGenreChange,
      options: [{ value: "all", label: t("All genres") }, ...genres.map((g) => ({ value: g, label: g }))],
    },
    onSortChange && { name: t("Sort by"), label: t("Sort by"), value: sort, onChange: onSortChange, options: SORT_OPTIONS },
    lender && {
      name: t("Lender"),
      label: t("Filter by lender"),
      narrows: true,
      value: lender.value,
      onChange: lender.onChange,
      options: [{ value: "all", label: t("Everyone") }, ...lender.names.map((n) => ({ value: n, label: n }))],
    },
    near && {
      name: t("Distance"),
      label: t("Filter by distance"),
      narrows: true,
      value: near.value,
      onChange: near.onChange,
      options: [{ value: "all", label: t("Anywhere") }, { value: "near", label: t("Near me") }],
    },
  ].filter(Boolean);

  const search = (value) => {
    onQueryChange(value);
    // The box stays in view on phones, so a new search can start far down the old results.
    if (isMobile && top.current?.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  };

  return (
    <>
      <div ref={top} className="scroll-mt-14" />
      {/* Sits right under the phone header (h-14). */}
      <div className="sticky top-14 z-30 -mx-4 px-4 py-2 mb-2 bg-background flex gap-2 md:flex-wrap md:static md:mx-0 md:p-0 md:mb-4">
        <SearchBox query={query} onQueryChange={search} />
        {isMobile ? filters.length > 0 && <FilterDrawer filters={filters} /> : filters.map((f) => (
          <ResponsiveSelect
            key={f.name}
            value={f.value}
            onValueChange={f.onChange}
            placeholder={f.name}
            label={f.label}
            triggerClassName="w-36 xl:w-44"
            options={f.options}
          />
        ))}
      </div>
    </>
  );
}
