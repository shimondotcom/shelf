import { useState } from "react";
import { Search, Loader2, Plus, BookOpen } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t, tn } from "@/i18n";

export default function OnboardingStep1Books({ libraryId, onNext }) {
  const [isbn, setIsbn] = useState("");
  const [fetching, setFetching] = useState(false);
  const [preview, setPreview] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [manualForm, setManualForm] = useState({ title: "", author: "" });
  const [showManual, setShowManual] = useState(false);
  const [addedBooks, setAddedBooks] = useState([]);
  const [saving, setSaving] = useState(false);

  const lookup = async () => {
    if (!isbn.trim()) return;
    setFetching(true);
    setNotFound(false);
    setPreview(null);
    const res = await api.functions.invoke("lookupBook", { isbn: isbn.trim() });
    const data = res.data;
    if (data?.found) {
      setPreview(data);
    } else {
      setNotFound(true);
      setShowManual(true);
    }
    setFetching(false);
  };

  const addBook = async (bookData) => {
    setSaving(true);
    const qrId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const book = await api.entities.Book.create({
      library_id: libraryId,
      title: bookData.title,
      author: bookData.author || "",
      isbn: isbn.trim() || undefined,
      cover_image: bookData.cover_image || "",
      published_year: bookData.published_year || "",
      publisher: bookData.publisher || "",
      description: bookData.description || "",
      pages: bookData.pages || null,
      language: bookData.language || "",
      subjects: bookData.subjects || [],
      edition: bookData.edition || "",
      binding: bookData.binding || "",
      status: "available",
      qr_code_id: qrId,
    });
    setAddedBooks((prev) => [...prev, book]);
    setIsbn("");
    setPreview(null);
    setNotFound(false);
    setShowManual(false);
    setManualForm({ title: "", author: "" });
    setSaving(false);
  };

  const addManual = () => {
    if (!manualForm.title.trim()) return;
    addBook({ title: manualForm.title, author: manualForm.author });
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-fraunces text-2xl font-medium mb-1">{t("Stock your shelf")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("Add books from your collection. Find the ISBN on the back of a book and type it in — we'll fill in the rest automatically.")}
        </p>
      </div>

      {/* ISBN input */}
      <div className="bg-card border border-border rounded-2xl p-5 mb-4">
        <label className="text-xs text-muted-foreground mb-1.5 block">{t("Enter ISBN from back of book")}</label>
        <div className="flex gap-2">
          <Input
            value={isbn}
            onChange={(e) => { setIsbn(e.target.value); setNotFound(false); setPreview(null); setShowManual(false); }}
            placeholder={t("e.g. {example}", { example: "9780743273565" })}
            onKeyDown={(e) => e.key === "Enter" && lookup()}
          />
          <Button onClick={lookup} disabled={fetching || !isbn.trim()} variant="outline" className="shrink-0">
            {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </Button>
        </div>
        {notFound && (
          <p className="text-xs text-destructive mt-2">{t("No book found for this ISBN.")}</p>
        )}
      </div>

      {/* Preview */}
      {preview && (
        <div className="bg-accent/40 border border-border rounded-2xl p-4 mb-4 flex gap-4 items-start">
          {preview.cover_image && (
            <img src={preview.cover_image} alt={t("cover")} className="w-16 h-24 object-cover rounded-lg shrink-0 shadow" />
          )}
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm"><bdi>{preview.title}</bdi></p>
            {preview.author && <p className="text-xs text-muted-foreground mt-0.5"><bdi>{preview.author}</bdi></p>}
            {preview.published_year && <p className="text-xs text-muted-foreground">{preview.published_year}</p>}
          </div>
          <Button size="sm" onClick={() => addBook(preview)} disabled={saving} className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90 shrink-0">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Plus className="w-3.5 h-3.5" /> {t("Add")}</>}
          </Button>
        </div>
      )}

      {/* Manual entry */}
      {showManual && (
        <div className="bg-card border border-border rounded-2xl p-5 mb-4 space-y-3">
          <p className="text-sm font-medium">{t("Add manually")}</p>
          <Input
            placeholder={t("Book title *")}
            value={manualForm.title}
            onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
          />
          <Input
            placeholder={t("Author")}
            value={manualForm.author}
            onChange={(e) => setManualForm({ ...manualForm, author: e.target.value })}
          />
          <Button size="sm" onClick={addManual} disabled={!manualForm.title.trim() || saving} className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="w-3.5 h-3.5" /> {t("Add Book")}
          </Button>
        </div>
      )}

      {/* Added books */}
      {addedBooks.length > 0 && (
        <div className="mb-6">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-2">{t("Added so far ({count})", { count: addedBooks.length })}</p>
          <div className="space-y-2">
            {addedBooks.map((b, i) => (
              <div key={i} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-2.5">
                {b.cover_image
                  ? <img src={b.cover_image} alt="" className="w-8 h-10 object-cover rounded shrink-0" />
                  : <div className="w-8 h-10 bg-muted rounded shrink-0 flex items-center justify-center"><BookOpen className="w-4 h-4 text-muted-foreground" /></div>
                }
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate"><bdi>{b.title}</bdi></p>
                  {b.author && <p className="text-xs text-muted-foreground truncate"><bdi>{b.author}</bdi></p>}
                </div>
                <span className="text-xs text-green-600 font-medium shrink-0">{t("✓ Added")}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation */}
      {addedBooks.length > 0 && addedBooks.length < 3 && (
        <p className="text-xs text-muted-foreground mt-4 text-center">
          {t("💡 Most people add at least 3 books — the more you share, the more you can borrow!")}
        </p>
      )}
      <div className="flex gap-3 mt-3">
        <Button
          onClick={onNext}
          className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {addedBooks.length === 0
            ? t("Skip for now →")
            : tn(addedBooks.length, "Continue with {count} book →", "Continue with {count} books →")}
        </Button>
      </div>
    </div>
  );
}