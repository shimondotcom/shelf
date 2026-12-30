import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, Loader2, Plus } from "lucide-react";
import { api } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOnReturn } from "@/hooks/useOnReturn";
import { useIsMobile } from "@/hooks/use-mobile";
import { getReading } from "@/lib/preload";
import { useRemembered } from "@/lib/remembered";
import { t } from "@/i18n";

const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

function PageForm({ item, onSave }) {
  const isMobile = useIsMobile(); // where typing right away would cover the page with a keyboard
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
        <Input type="number" inputMode="numeric" min="1" max={pages || 20000} required autoFocus={!isMobile} value={page} onChange={(e) => setPage(e.target.value)} className="mt-1 h-9 w-24" />
      </label>
      <label className="text-xs text-muted-foreground">
        {t("Pages in the book")}
        <Input type="number" inputMode="numeric" min="1" max="20000" value={pages} onChange={(e) => setPages(e.target.value)} className="mt-1 h-9 w-24" />
      </label>
      <Button type="submit" size="sm" className="h-9">{t("Save")}</Button>
    </form>
  );
}

function ProgressBar({ item, className }) {
  return (
    <span className={`block h-1.5 rounded-full bg-secondary overflow-hidden ${className}`} role="progressbar" aria-label={item.title} aria-valuenow={item.percent} aria-valuemin={0} aria-valuemax={100}>
      <span className="block h-full rounded-full bg-primary" style={{ width: `${item.percent}%` }} />
    </span>
  );
}

const pageText = (item) => (item.pages ? t("Page {page} of {pages}", { page: item.page, pages: item.pages }) : t("Page {page}", { page: item.page }));

// One slim row with how far along you are. Clicking it opens the page and the rest.
function ReadingRow({ item, onAct }) {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (change) => {
    setBusy(true);
    try {
      if (await onAct(item, change)) setOpen(false);
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (await confirm({ title: t("Stop keeping track of this book?"), confirmText: t("Stop keeping track") })) act({ action: "stop" });
  };
  return (
    <li className="min-w-0 md:rounded-xl md:border md:border-border md:bg-card">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {item.cover_image
          ? <img src={item.cover_image} alt="" className="w-7 h-10 rounded object-cover shrink-0" />
          : <span className="w-7 h-10 rounded bg-accent flex items-center justify-center text-sm shrink-0">📖</span>}
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-3">
            <span className="flex flex-1 min-w-0 text-sm font-medium leading-snug"><bdi className={open ? "" : "truncate"}>{item.title}</bdi></span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {item.percent != null ? `${item.percent}%` : item.page ? pageText(item) : t("Set your page")}
            </span>
          </span>
          {item.percent != null && <ProgressBar item={item} className="mt-2" />}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 pb-4">
          <PageForm item={item} onSave={(change) => act({ action: "update", ...change })} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={busy} className="gap-1.5" onClick={() => act({ action: "finish" })}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} {t("I finished it")}
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} className="text-muted-foreground" onClick={stop}>{t("Stop keeping track")}</Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{t("Only you see your page. You can also text it to Dewey, like \"page 150\".")}</p>
        </div>
      )}
    </li>
  );
}

// What you're reading and your page in it, at the top of your shelf. The same list Dewey
// keeps: it also has borrowed books and ones that aren't on Shelf. `books` are your own.
export default function ReadingNow({ books, onShelfChanged }) {
  const [{ reading, streak }, setData] = useRemembered("reading", { reading: null, streak: 0 });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (options) => {
    try {
      setData(await getReading(options));
    } catch (e) {
      console.error("Failed to load what you're reading", e);
    }
  }, [setData]);
  // Marking a book on the shelf below changes this list too.
  const marked = books.filter((b) => b.status === "personal").map((b) => b.id).join();
  useEffect(() => { load(); }, [load, marked]);
  useOnReturn(() => load({ fresh: true }));

  const save = async (change) => {
    setError("");
    try {
      const { data } = await api.functions.invoke("updateReading", change);
      await load({ fresh: true });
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
      {adding && <Button type="button" variant="ghost" onClick={() => setAdding(false)}>{t("Cancel")}</Button>}
    </form>
  );

  if (!reading) return null;
  const act = (it, change) => save({ id: it.id, book_id: it.book_id, ...change });
  const canAdd = reading.length > 0 && !adding;
  const days = streak > 1 && <span className="text-sm text-muted-foreground whitespace-nowrap">🔥 {t("{count} days in a row", { count: streak })}</span>;

  return (
    <section className="mb-8 md:mb-10">
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 mb-1 md:mb-2">
        <h2 className="font-fraunces text-xl md:text-2xl font-medium">{t("Reading now")}</h2>
        {days}
        {canAdd && (
          <Button variant="ghost" size="icon" className="ms-auto md:ms-0 h-9 w-9 text-muted-foreground" title={t("Add a book")} aria-label={t("Add a book")} onClick={() => setAdding(true)}><Plus className="w-5 h-5" /></Button>
        )}
      </div>
      {(adding || !reading.length) && <div className="mb-3">{form}</div>}
      {reading.length > 0 && (
        <ul className="max-md:divide-y max-md:divide-border max-md:rounded-xl max-md:border max-md:border-border max-md:bg-card md:grid md:grid-cols-2 md:items-start md:gap-3">
          {reading.map((item) => <ReadingRow key={item.id || item.book_id} item={item} onAct={act} />)}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}
