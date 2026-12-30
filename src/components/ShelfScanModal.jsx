import { useState, useRef } from "react";
import { X, Camera, Loader2, Check, AlertCircle, ScanLine, Pencil, Plus, Trash2 } from "lucide-react";
import { api, supabase } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PhotoWays, { BetaNote } from "./PhotoWays.jsx";
import BarcodeScanner from "./BarcodeScanner.jsx";
import { useBackToClose } from "@/hooks/useBackToClose";
import { rich, t, tn } from "@/i18n";

// Recommended sweet spot for a photo of books lying flat. A whole shelf, read from its spines, can have more.
const MAX_BOOKS = 20;

// Steps: "capture" → "processing" → "review" → "importing" → "done"
export default function ShelfScanModal({ libraryId, onImported, onClose }) {
  useBackToClose(onClose);
  const [step, setStep] = useState("capture");
  const [error, setError] = useState(null);
  const [tooMany, setTooMany] = useState(null); // number detected when over the limit
  const [unread, setUnread] = useState(0); // on a photo of a whole shelf
  const [progressText, setProgressText] = useState("");
  const [items, setItems] = useState([]); // { id, status: 'verified'|'unverified', ...bookFields, matches: [] }
  const [scanningItemId, setScanningItemId] = useState(null);
  const [importResult, setImportResult] = useState({ added: 0, skipped: 0 });
  const fileInputRef = useRef(null);

  const verifiedCount = items.filter((i) => i.status === "verified" && !i.excluded).length;
  const includedCount = items.filter((i) => !i.excluded).length;

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setTooMany(null);
    setStep("processing");
    try {
      // The same reader as Dewey on WhatsApp: barcodes on the backs first, then titles.
      // Full resolution (barcodes need every pixel), so it goes to storage first; the
      // server reads it, then deletes it.
      setProgressText(t("Uploading your photo…"));
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) throw new Error("Not signed in");
      const ext = (file.name?.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `uploads/${auth.session.user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("covers").upload(path, file, { contentType: file.type || "image/jpeg" });
      if (upErr) throw upErr;

      setProgressText(t("Reading your books… this takes about half a minute."));
      const res = await fetch("/api/agent/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.session.access_token}` },
        body: JSON.stringify({ image_path: path }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        setError(t("That's {limit} photos today, which is Shelf's daily limit. Try again tomorrow.", { limit: body.limit }));
        setStep("capture");
        return;
      }
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      const results = body.results || [];

      if (!body.shelf && (body.total || 0) > MAX_BOOKS) {
        setTooMany(body.total);
        setStep("capture");
        return;
      }
      if (results.length === 0) {
        setError(t("We couldn't read any books in that photo. Try again closer, in good light, with the titles or the barcodes showing."));
        setStep("capture");
        return;
      }

      const mapped = results.map((r, idx) => {
        const guess = r.query || {};
        if (r.found) {
          return {
            id: `item-${idx}-${Date.now()}`,
            status: "verified",
            title: r.title || guess.title || "",
            author: r.author || guess.author || "",
            description: r.description || "",
            cover_image: r.cover_image || "",
            published_year: r.published_year || "",
            publisher: r.publisher || "",
            pages: r.pages || null,
            language: r.language || "",
            subjects: r.subjects || [],
            edition: r.edition || "",
            binding: r.binding || "",
            isbn: r.isbn13 || r.isbn10 || "",
            matches: r.matches || [],
            owned: !!r.owned,
            excluded: !!r.owned,
          };
        }
        return {
          id: `item-${idx}-${Date.now()}`,
          status: "unverified",
          title: guess.title || "",
          author: guess.author || "",
          description: "",
          cover_image: r.cover_image || "",
          published_year: "",
          isbn: guess.isbn || "",
          matches: [],
          owned: !!r.owned,
          excluded: !!r.owned,
        };
      });

      setItems(mapped);
      setUnread(body.shelf ? body.unreadable_count || 0 : 0);
      setStep("review");
    } catch (err) {
      console.error("Shelf scan failed:", err);
      setError(t("Something went wrong scanning your shelf. Please try again."));
      setStep("capture");
    }
  };

  const updateItem = (id, patch) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const applyMatch = (id, match) => {
    updateItem(id, {
      status: "verified",
      title: match.title || "",
      author: match.author || "",
      description: match.description || "",
      cover_image: match.cover_image || "",
      published_year: match.published_year || "",
      publisher: match.publisher || "",
      pages: match.pages || null,
      language: match.language || "",
      subjects: match.subjects || [],
      edition: match.edition || "",
      binding: match.binding || "",
      isbn: match.isbn13 || match.isbn10 || "",
    });
  };

  const handleBarcode = async (id, code) => {
    setScanningItemId(null);
    const cleanIsbn = code.replace(/[^0-9Xx]/g, "");
    updateItem(id, { isbn: cleanIsbn });
    try {
      const res = await api.functions.invoke("lookupBook", { isbn: cleanIsbn });
      const data = res.data;
      if (data?.found) {
        updateItem(id, {
          status: "verified",
          title: data.title || "",
          author: data.author || "",
          description: data.description || "",
          cover_image: data.cover_image || "",
          published_year: data.published_year || "",
          publisher: data.publisher || "",
          pages: data.pages || null,
          language: data.language || "",
          subjects: data.subjects || [],
          edition: data.edition || "",
          binding: data.binding || "",
          isbn: data.isbn13 || data.isbn10 || cleanIsbn,
        });
      }
    } catch (err) {
      console.error("Barcode lookup failed:", err);
    }
  };

  const handleImport = async () => {
    const toImport = items.filter((it) => !it.excluded && it.title.trim());
    if (toImport.length === 0) return;
    setStep("importing");
    let added = 0;
    let skipped = 0;
    for (let i = 0; i < toImport.length; i++) {
      const it = toImport[i];
      setProgressText(t("Adding book {current} of {total}…", { current: i + 1, total: toImport.length }));
      const qrId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const bookData = {
        library_id: libraryId,
        title: it.title.trim(),
        author: it.author || undefined,
        description: it.description || undefined,
        cover_image: it.cover_image || undefined,
        published_year: it.published_year || undefined,
        publisher: it.publisher || undefined,
        pages: it.pages || undefined,
        language: it.language || undefined,
        subjects: it.subjects?.length ? it.subjects : undefined,
        edition: it.edition || undefined,
        binding: it.binding || undefined,
        isbn: it.isbn || undefined,
        status: "available",
        qr_code_id: qrId,
      };
      try {
        // allowDuplicate so a shelf import never stalls on a duplicate prompt.
        const res = await api.functions.invoke("createBook", { bookData, allowDuplicate: true });
        if (res?.data?.book) added++;
        else skipped++;
      } catch (err) {
        console.error("Failed to import book:", it.title, err);
        skipped++;
      }
    }
    setImportResult({ added, skipped });
    setStep("done");
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4">
      <div className="relative bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-lg h-full sm:h-auto sm:max-h-[90%] flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0 safe-top sm:pt-3">
          <div>
            <h2 className="font-fraunces text-lg font-medium">{t("Scan a Shelf")}</h2>
            {step === "review" && (
              <p className="text-xs text-muted-foreground">
                {t("{verifiedCount} of {includedCount} verified", { verifiedCount, includedCount })}
              </p>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-11 w-11 -me-2 rounded-full" aria-label={t("Close")}>
            <X className="w-6 h-6" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {step === "capture" && (
            <div className="p-6 flex flex-col items-center text-center">
              <PhotoWays className="w-full max-w-sm mb-4" />
              <h3 className="font-fraunces text-xl mb-2">{t("Snap a photo of your books")}</h3>
              <p className="text-sm text-muted-foreground mb-1 max-w-sm">
                {t("Lay up to 10 books flat, showing the covers or the barcodes on the backs. Or photograph one shelf of your bookcase (up to about 30 books), close enough to read the spines.")}
              </p>
              <BetaNote className="mb-6 mt-1 max-w-sm" />

              {tooMany && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-start">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700">
                    {rich("We spotted around <0>{tooMany} books</0> — that's a lot to read accurately. Please retake the photo with {MAX_BOOKS} books or fewer.", { tooMany, MAX_BOOKS }, [<strong />])}
                  </p>
                </div>
              )}
              {error && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-start">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700">
                    {error}
                  </p>
                </div>
              )}

              <Button
                onClick={() => fileInputRef.current?.click()}
                className="w-full max-w-xs h-14 text-base gap-3 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Camera className="w-5 h-5" /> {t("Take / Upload Photo")}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handlePhoto}
              />
            </div>
          )}

          {(step === "processing" || step === "importing") && (
            <div className="p-10 flex flex-col items-center text-center">
              <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
              <p className="text-sm text-muted-foreground">{progressText}</p>
            </div>
          )}

          {step === "review" && (
            <div className="p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                {t("We verified the books below against ISBNdb. Review the highlighted ones, then import.")}
              </p>
              {unread > 0 && (
                <p className="text-xs text-muted-foreground">
                  {tn(unread, "We couldn't read {count} more book. Add it by title, or with a closer photo.", "We couldn't read {count} more books. Add them by title, or with a closer photo.")}
                </p>
              )}
              {items.map((it) => (
                <ReviewRow
                  key={it.id}
                  item={it}
                  onUpdate={(patch) => updateItem(it.id, patch)}
                  onApplyMatch={(m) => applyMatch(it.id, m)}
                  onScan={() => setScanningItemId(it.id)}
                  onToggleExclude={() => updateItem(it.id, { excluded: !it.excluded })}
                />
              ))}
            </div>
          )}

          {step === "done" && (
            <div className="p-10 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center mb-4">
                <Check className="w-8 h-8 text-green-600" />
              </div>
              <h3 className="font-fraunces text-xl mb-2">{tn(importResult.added, "Added {count} book!", "Added {count} books!")}</h3>
              {importResult.skipped > 0 && (
                <p className="text-sm text-muted-foreground mb-4">{t("{skipped} couldn't be added.", { skipped: importResult.skipped })}</p>
              )}
              <Button onClick={onImported} className="bg-primary text-primary-foreground hover:bg-primary/90">{t("Done")}</Button>
            </div>
          )}
        </div>

        {/* Footer */}
        {step === "review" && (
          <div className="flex gap-2 px-4 py-3 border-t border-border shrink-0">
            <Button variant="outline" onClick={onClose} className="flex-1">{t("Cancel")}</Button>
            <Button
              onClick={handleImport}
              disabled={includedCount === 0}
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {tn(includedCount, "Import {count} book", "Import {count} books")}
            </Button>
          </div>
        )}

        {scanningItemId && (
          <BarcodeScanner
            onScanned={(code) => handleBarcode(scanningItemId, code)}
            onClose={() => setScanningItemId(null)}
          />
        )}
      </div>
    </div>
  );
}

function ReviewRow({ item, onUpdate, onApplyMatch, onScan, onToggleExclude }) {
  const [editing, setEditing] = useState(false);
  const verified = item.status === "verified";

  return (
    <div
      className={`rounded-xl border p-3 ${
        item.excluded
          ? "border-border bg-muted/30 opacity-50"
          : verified
          ? "border-green-200 bg-green-50/50"
          : "border-amber-200 bg-amber-50/50"
      }`}
    >
      <div className="flex gap-3">
        <div className="w-12 h-16 rounded border border-border bg-accent flex items-center justify-center shrink-0 overflow-hidden">
          {item.cover_image ? (
            <img src={item.cover_image} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-xl">📖</span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="space-y-2">
              <Input
                value={item.title}
                onChange={(e) => onUpdate({ title: e.target.value })}
                placeholder={t("Title")}
                className="h-8 text-sm"
              />
              <Input
                value={item.author}
                onChange={(e) => onUpdate({ author: e.target.value })}
                placeholder={t("Author")}
                className="h-8 text-sm"
              />
            </div>
          ) : (
            <>
              <p className="text-sm font-medium leading-snug line-clamp-2">{item.title || t("Untitled")}</p>
              {item.author && <p className="text-xs text-muted-foreground truncate"><bdi>{item.author}</bdi></p>}
            </>
          )}

          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {item.owned ? (
              <span className="inline-flex items-center gap-1 text-[11px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">
                <Check className="w-3 h-3" /> {t("Already on your shelf")}
              </span>
            ) : verified ? (
              <span className="inline-flex items-center gap-1 text-[11px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">
                <Check className="w-3 h-3" /> {t("Verified")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
                <AlertCircle className="w-3 h-3" /> {t("Needs review")}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing((v) => !v)} aria-label={t("Edit")}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={onToggleExclude} aria-label={item.excluded ? t("Add") : t("Remove")}>
            {item.excluded ? <Plus className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </div>

      {/* "Did you mean" alternates + barcode fallback for unverified items */}
      {!verified && !item.excluded && (
        <div className="mt-2 pt-2 border-t border-amber-200/60 space-y-2">
          {item.matches?.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground">{t("Did you mean…")}</p>
              {item.matches.slice(0, 3).map((m, i) => (
                <button
                  key={i}
                  onClick={() => onApplyMatch(m)}
                  className="w-full text-start text-xs bg-card border border-border rounded-lg px-2 py-1.5 hover:border-primary transition-colors"
                >
                  <span className="font-medium">{m.title}</span>
                  {m.author && <span className="text-muted-foreground"> — {m.author}</span>}
                </button>
              ))}
            </div>
          )}
          <Button variant="outline" size="sm" className="w-full gap-1.5 text-xs" onClick={onScan}>
            <ScanLine className="w-3.5 h-3.5" /> {t("Scan barcode to confirm")}
          </Button>
        </div>
      )}
    </div>
  );
}