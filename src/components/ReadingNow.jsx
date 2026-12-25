import { useCallback, useEffect, useState } from "react";
import { BookOpen, Check, Loader2, MoreHorizontal, Plus, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useOnReturn } from "@/hooks/useOnReturn";
import { t } from "@/i18n";

const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

function PageForm({ item, onSave, onCancel }) {
  const [page, setPage] = useState(item.page || "");
  const [pages, setPages] = useState(item.pages || "");
  const submit = (e) => {
    e.preventDefault();
    onSave({ page: Number(page), ...(pages ? { pages: Number(pages) } : {}) });
  };
  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
      <label className="text-xs text-muted-foreground">
        {t("Page you're on")}
        <Input type="number" inputMode="numeric" min="1" max={pages || 20000} required autoFocus value={page} onChange={(e) => setPage(e.target.value)} className="mt-1 h-9 w-24" />
      </label>
      <label className="text-xs text-muted-foreground">
        {t("Pages in the book")}
        <Input type="number" inputMode="numeric" min="1" max="20000" value={pages} onChange={(e) => setPages(e.target.value)} className="mt-1 h-9 w-24" />
      </label>
      <Button type="submit" size="sm" className="h-9">{t("Save")}</Button>
      <Button type="button" variant="ghost" size="sm" className="h-9" onClick={onCancel}>{t("Cancel")}</Button>
    </form>
  );
}

function ReadingCard({ item, onAct }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (change) => {
    setBusy(true);
    try {
      if (await onAct(item, change)) setEditing(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex gap-4 rounded-xl border border-border bg-card p-4">
      {item.cover_image
        ? <img src={item.cover_image} alt="" className="w-16 h-24 rounded-md object-cover shadow-sm shrink-0" />
        : <span className="w-16 h-24 rounded-md bg-accent flex items-center justify-center text-2xl shrink-0">📖</span>}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className="font-medium leading-snug line-clamp-2"><bdi>{item.title}</bdi></p>
            {item.author && <p className="mt-0.5 text-xs text-muted-foreground truncate"><bdi>{item.author}</bdi></p>}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger disabled={busy} aria-label={t("Options for {title}", { title: item.title })} className="shrink-0 -mt-1.5 -me-1.5 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <MoreHorizontal className="w-4 h-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => act({ action: "stop" })}><X className="w-4 h-4 me-2" /> {t("Stop keeping track")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {item.percent != null && (
          <div className="mt-3 h-1.5 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-label={item.title} aria-valuenow={item.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${item.percent}%` }} />
          </div>
        )}
        {item.page && (
          <p className="mt-1.5 text-sm text-muted-foreground">
            {item.pages ? t("Page {page} of {pages}", { page: item.page, pages: item.pages }) : t("Page {page}", { page: item.page })}
            {item.percent != null && <> · {item.percent}%</>}
          </p>
        )}
        {editing ? <PageForm item={item} onSave={(change) => act({ action: "update", ...change })} onCancel={() => setEditing(false)} /> : (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing(true)}>{item.page ? t("Update page") : t("Set your page")}</Button>
            <Button variant="ghost" size="sm" disabled={busy} className="gap-1.5" onClick={() => act({ action: "finish" })}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} {t("I finished it")}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

// What you're reading and your page in it, at the top of your shelf. The same list Dewey
// keeps: it also has borrowed books and ones that aren't on Shelf. `books` are your own.
export default function ReadingNow({ books, onShelfChanged }) {
  const [reading, setReading] = useState(null);
  const [streak, setStreak] = useState(0);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.functions.invoke("getMyReading", {});
      setReading(data.reading);
      setStreak(data.streak);
    } catch (e) {
      console.error("Failed to load what you're reading", e);
    }
  }, []);
  // Marking a book on the shelf below changes this list too.
  const marked = books.filter((b) => b.status === "personal").map((b) => b.id).join();
  useEffect(() => { load(); }, [load, marked]);
  useOnReturn(load);

  const save = async (change) => {
    setError("");
    try {
      const { data } = await api.functions.invoke("updateReading", change);
      await load();
      if (data.marked || data.freed) onShelfChanged();
      return true;
    } catch (e) {
      setError(e?.response?.data?.error || t("Something went wrong. Please try again."));
      return false;
    }
  };

  const start = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const mine = books.find((b) => b.status !== "checked_out" && sameTitle(b.title, title));
    if (await save({ action: "update", title, ...(mine && { book_id: mine.id }) })) {
      setTitle("");
      setAdding(false);
    }
    setSaving(false);
  };

  const form = (
    <form onSubmit={start} className="flex w-full max-w-md gap-2">
      <Input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setAdding(false)} list="reading-now-books" placeholder={t("What are you reading?")} aria-label={t("What are you reading?")} autoFocus={adding} maxLength={300} />
      <datalist id="reading-now-books">
        {books.filter((b) => b.status !== "checked_out").map((b) => <option key={b.id} value={b.title} />)}
      </datalist>
      <Button type="submit" disabled={saving || !title.trim()}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Add")}</Button>
    </form>
  );

  if (!reading) return null;
  // The books and the "add" tile share the grid; the tile fills what's left of its row.
  const tiles = reading.length + 1;
  const wide = tiles > 2;
  const span = `${tiles % 2 ? "md:col-span-2" : ""} ${wide ? ["2xl:col-span-1", "2xl:col-span-3", "2xl:col-span-2"][tiles % 3] : ""}`;
  return (
    <section className="mb-10">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-3">
        <h2 className="font-fraunces text-2xl font-medium flex items-center gap-2"><BookOpen className="w-5 h-5 text-primary" /> {t("Reading now")}</h2>
        {streak > 1 && <span className="text-sm text-muted-foreground whitespace-nowrap">🔥 {t("{count} days in a row", { count: streak })}</span>}
      </div>
      {reading.length > 0 ? (
        <ul className={`grid gap-3 md:grid-cols-2 ${wide ? "2xl:grid-cols-3" : ""}`}>
          {reading.map((item) => (
            <ReadingCard key={item.id || item.book_id} item={item} onAct={(it, change) => save({ id: it.id, book_id: it.book_id, ...change })} />
          ))}
          <li className={span}>
            {adding ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-border p-4">{form}</div>
            ) : (
              <button type="button" onClick={() => setAdding(true)} className="flex h-full w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground hover:border-primary/50 hover:bg-card hover:text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Plus className="w-4 h-4" /> {t("Add a book you're reading")}
              </button>
            )}
          </li>
        </ul>
      ) : form}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{t("Only you see your page. You can also text it to Dewey, like \"page 150\".")}</p>
    </section>
  );
}
