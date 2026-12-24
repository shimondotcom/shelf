import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import ResponsiveSelect from "@/components/ResponsiveSelect";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export const SORT_OPTIONS = [
  { value: "recent", label: t("Recently added") },
  { value: "title", label: t("Title (A–Z)") },
  { value: "author", label: t("Author (A–Z)") },
  { value: "year_new", label: t("Newest published") },
  { value: "year_old", label: t("Oldest published") },
];

// Derive a unique, sorted list of genres from a book list
export function getGenres(books) {
  const set = new Set();
  for (const b of books) {
    (b.subjects || []).forEach((s) => s && set.add(s));
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

// Filter + sort a list of books based on the current controls
export function applyBookFilters(books, { query, genre, sort }) {
  let result = [...books];

  if (query?.trim()) {
    const q = query.trim().toLowerCase();
    result = result.filter(
      (b) =>
        (b.title || "").toLowerCase().includes(q) ||
        (b.author || "").toLowerCase().includes(q)
    );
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

export default function BookFilterBar({ query, onQueryChange, genre, onGenreChange, sort, onSortChange, genres, extraControl }) {
  return (
    <div className="flex flex-col sm:flex-row gap-2 mb-4">
      <div className="relative flex-1">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t("Search by title or author...")}
          className="ps-9"
        />
      </div>
      {/* On phones the selects share rows, with genre on its own when there are three. */}
      <div className="grid grid-cols-2 gap-2 sm:contents">
        <div className={cn("min-w-0", extraControl && "col-span-2")}>
          <ResponsiveSelect
            value={genre}
            onValueChange={onGenreChange}
            placeholder={t("Genre")}
            label={t("Filter by genre")}
            triggerClassName="w-full sm:w-36 xl:w-44"
            options={[{ value: "all", label: t("All genres") }, ...genres.map((g) => ({ value: g, label: g }))]}
          />
        </div>
        <div className="min-w-0">
          <ResponsiveSelect
            value={sort}
            onValueChange={onSortChange}
            placeholder={t("Sort by")}
            label={t("Sort by")}
            triggerClassName="w-full sm:w-36 xl:w-44"
            options={SORT_OPTIONS}
          />
        </div>
        {extraControl && <div className="min-w-0">{extraControl}</div>}
      </div>
    </div>
  );
}