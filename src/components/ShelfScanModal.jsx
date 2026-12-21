import { useState, useRef } from "react";
import { X, Camera, Loader2, Check, AlertCircle, ScanLine, Pencil, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import BarcodeScanner from "./BarcodeScanner.jsx";

// Recommended sweet spot for a single shelf photo.
const MAX_BOOKS = 20;

// Steps: "capture" → "processing" → "review" → "importing" → "done"
export default function ShelfScanModal({ libraryId, onImported, onClose }) {
  const [step, setStep] = useState("capture");
  const [error, setError] = useState(null);
  const [upgrade, setUpgrade] = useState(false);
  const [tooMany, setTooMany] = useState(null); // number detected when over the limit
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
    setUpgrade(false);
    setTooMany(null);
    setStep("processing");
    try {
      setProgressText("Uploading your shelf photo…");
      const { file_url } = await base44.integrations.Core.UploadFile({ file });

      setProgressText("Reading the spines…");
      const extractRes = await base44.functions.invoke("extractBooksFromShelf", { image_url: file_url });
      const detected = extractRes?.data?.books || [];
      const totalSpines = extractRes?.data?.total_spines_detected || detected.length;

      if (totalSpines > MAX_BOOKS) {
        setTooMany(totalSpines);
        setStep("capture");
        return;
      }
      if (detected.length === 0) {
        setError("We couldn't read any book titles in that photo. Try again with a clearer, closer shot of the spines.");
        setStep("capture");
        return;
      }

      setProgressText(`Verifying ${detected.length} book${detected.length !== 1 ? "s" : ""} against ISBNdb…`);
      const lookupRes = await base44.functions.invoke("bulkLookupBooks", { queries: detected });
      const results = lookupRes?.data?.results || [];

      const mapped = results.map((r, idx) => {
        const guess = r.query || detected[idx] || {};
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
            excluded: false,
          };
        }
        return {
          id: `item-${idx}-${Date.now()}`,
          status: "unverified",
          title: guess.title || "",
          author: guess.author || "",
          description: "",
          cover_image: "",
          published_year: "",
          isbn: "",
          matches: [],
          excluded: false,
        };
      });

      setItems(mapped);
      setStep("review");
    } catch (err) {
      console.error("Shelf scan failed:", err);
      const overLimit = err?.data?.upgrade;
      setError(overLimit ? err.data.error : "Something went wrong scanning your shelf. Please try again.");
      setUpgrade(!!overLimit);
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
      const res = await base44.functions.invoke("lookupBook", { isbn: cleanIsbn });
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
      setProgressText(`Adding book ${i + 1} of ${toImport.length}…`);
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
        const res = await base44.functions.invoke("createBook", { bookData, allowDuplicate: true });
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
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4">
      <div className="relative bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0 safe-top sm:pt-3">
          <div>
            <h2 className="font-fraunces text-lg font-medium">Scan a Shelf</h2>
            {step === "review" && (
              <p className="text-xs text-muted-foreground">
                {verifiedCount} of {includedCount} verified
              </p>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-11 w-11 -mr-2 rounded-full" aria-label="Close">
            <X className="w-6 h-6" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {step === "capture" && (
            <div className="p-6 flex flex-col items-center text-center">
              <div className="text-5xl mb-4">📸</div>
              <h3 className="font-fraunces text-xl mb-2">Snap a photo of your shelf</h3>
              <p className="text-sm text-muted-foreground mb-1 max-w-sm">
                Take a clear photo of the book spines and we'll identify them for you automatically.
              </p>
              <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                For best results, capture <strong>up to {MAX_BOOKS} books</strong> at a time.
              </p>

              {tooMany && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-left">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700">
                    We spotted around <strong>{tooMany} books</strong> — that's a lot to read accurately.
                    Please retake the photo with {MAX_BOOKS} books or fewer.
                  </p>
                </div>
              )}
              {error && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-left">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700">
                    {error}
                    {upgrade && <> <a href="/plan" className="underline font-medium">See Shelf Plus</a></>}
                  </p>
                </div>
              )}

              <Button
                onClick={() => fileInputRef.current?.click()}
                className="w-full max-w-xs h-14 text-base gap-3 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Camera className="w-5 h-5" /> Take / Upload Photo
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
                We verified the books below against ISBNdb. Review the highlighted ones, then import.
              </p>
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
              <h3 className="font-fraunces text-xl mb-2">Added {importResult.added} book{importResult.added !== 1 ? "s" : ""}!</h3>
              {importResult.skipped > 0 && (
                <p className="text-sm text-muted-foreground mb-4">{importResult.skipped} couldn't be added.</p>
              )}
              <Button onClick={onImported} className="bg-primary text-primary-foreground hover:bg-primary/90">Done</Button>
            </div>
          )}
        </div>

        {/* Footer */}
        {step === "review" && (
          <div className="flex gap-2 px-4 py-3 border-t border-border shrink-0">
            <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
            <Button
              onClick={handleImport}
              disabled={includedCount === 0}
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Import {includedCount} book{includedCount !== 1 ? "s" : ""}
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
                placeholder="Title"
                className="h-8 text-sm"
              />
              <Input
                value={item.author}
                onChange={(e) => onUpdate({ author: e.target.value })}
                placeholder="Author"
                className="h-8 text-sm"
              />
            </div>
          ) : (
            <>
              <p className="text-sm font-medium leading-snug line-clamp-2">{item.title || "Untitled"}</p>
              {item.author && <p className="text-xs text-muted-foreground truncate">{item.author}</p>}
            </>
          )}

          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {verified ? (
              <span className="inline-flex items-center gap-1 text-[11px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">
                <Check className="w-3 h-3" /> Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
                <AlertCircle className="w-3 h-3" /> Needs review
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing((v) => !v)} aria-label="Edit">
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={onToggleExclude} aria-label="Remove">
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* "Did you mean" alternates + barcode fallback for unverified items */}
      {!verified && !item.excluded && (
        <div className="mt-2 pt-2 border-t border-amber-200/60 space-y-2">
          {item.matches?.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground">Did you mean…</p>
              {item.matches.slice(0, 3).map((m, i) => (
                <button
                  key={i}
                  onClick={() => onApplyMatch(m)}
                  className="w-full text-left text-xs bg-card border border-border rounded-lg px-2 py-1.5 hover:border-primary transition-colors"
                >
                  <span className="font-medium">{m.title}</span>
                  {m.author && <span className="text-muted-foreground"> — {m.author}</span>}
                </button>
              ))}
            </div>
          )}
          <Button variant="outline" size="sm" className="w-full gap-1.5 text-xs" onClick={onScan}>
            <ScanLine className="w-3.5 h-3.5" /> Scan barcode to confirm
          </Button>
        </div>
      )}
    </div>
  );
}