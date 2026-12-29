import { useState } from "react";
import { Loader2, ScanBarcode, Search } from "lucide-react";
import { api } from "@/api/client";
import BarcodeScanner from "@/components/BarcodeScanner";
import BookCover from "@/components/stickers/BookCover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t, tServer } from "@/i18n";

// Which book is this sticker in? The barcode is quickest; old books have none, so a title works
// too. onName saves the choice.
export default function NameBook({ code, onName, onSkip, skipLabel }) {
  const [scanning, setScanning] = useState(false);
  const [title, setTitle] = useState("");
  const [isbn, setIsbn] = useState("");
  const [books, setBooks] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work) => {
    setBusy(true);
    setError("");
    try { await work(); } catch (e) {
      setError(tServer(e?.message) || t("Something went wrong. Please try again."));
    } finally { setBusy(false); }
  };

  const scanned = (barcode) => {
    setScanning(false);
    run(async () => {
      const { data } = await api.functions.invoke("bookSticker", { code, action: "look_up", isbn: barcode });
      setBooks(data.books.length ? data.books : null);
      setIsbn(/^97[89]\d{10}$/.test(barcode) ? barcode : "");
      if (!data.books.length) setError(t("We couldn't find that barcode. Type the title instead."));
    });
  };

  const search = (e) => {
    e.preventDefault();
    if (title.trim().length < 2) return;
    run(async () => {
      const { data } = await api.functions.invoke("bookSticker", { code, action: "look_up", title });
      setBooks(data.books);
    });
  };

  return (
    <div className="space-y-5">
      <Button size="lg" className="w-full h-14 gap-2 text-base" disabled={busy} onClick={() => setScanning(true)}>
        <ScanBarcode className="w-5 h-5" /> {t("Scan the barcode")}
      </Button>

      <form onSubmit={search} className="space-y-2">
        <label htmlFor="sticker-title" className="text-sm text-muted-foreground">{t("No barcode? Type the title")}</label>
        <div className="flex gap-2">
          <Input id="sticker-title" dir={title ? "auto" : undefined} className="h-11 text-base" maxLength={150} value={title} onChange={(e) => { setTitle(e.target.value); setBooks(null); }} />
          <Button type="submit" variant="outline" className="h-11 px-4" disabled={busy || title.trim().length < 2} aria-label={t("Search")}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </Button>
        </div>
      </form>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {books && (
        <div className="space-y-2">
          {books.length > 0 && <p className="text-sm font-medium">{t("Is it this one?")}</p>}
          {books.map((b) => (
            <button key={`${b.isbn}${b.title}${b.author}`} type="button" disabled={busy} onClick={() => run(() => onName(b))}
              className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-border bg-card text-start hover:border-primary transition-colors">
              <BookCover url={b.cover_image} className="w-11 rounded" />
              <span className="min-w-0">
                <span className="block font-medium leading-tight line-clamp-2"><bdi>{b.title}</bdi></span>
                {b.author && <span className="block text-sm text-muted-foreground truncate"><bdi>{b.author}</bdi></span>}
              </span>
            </button>
          ))}
          {title.trim().length > 1 && (
            <Button variant="outline" className="w-full h-auto min-h-11 whitespace-normal" disabled={busy} onClick={() => run(() => onName({ title, isbn }))}>
              {t("Use \"{title}\"", { title: title.trim() })}
            </Button>
          )}
        </div>
      )}

      {onSkip && <Button variant="ghost" className="w-full text-muted-foreground" disabled={busy} onClick={onSkip}>{skipLabel}</Button>}
      {scanning && <BarcodeScanner onScanned={scanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
