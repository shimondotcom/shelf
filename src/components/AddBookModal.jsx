import { useState, useRef } from "react";
import { X, Search, Loader2, Camera, ScanLine } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import BarcodeScanner from "./BarcodeScanner.jsx";
import { useBackToClose } from "@/hooks/useBackToClose";
import { rich, t } from "@/i18n";

export default function AddBookModal({ libraryId, onAdded, onClose }) {
  useBackToClose(onClose);
  const [isbn, setIsbn] = useState("");
  const [fetching, setFetching] = useState(false);
  const [lookingUpCover, setLookingUpCover] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [loanable, setLoanable] = useState(true); // true = available, false = personal
  const [showScanner, setShowScanner] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState(null); // { existingTitle } when a duplicate is detected
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    title: "", author: "", description: "", cover_image: "", published_year: "",
    publisher: "", pages: "", language: "", subjects: [], edition: "", binding: "",
  });

  const fetchByISBN = async (overrideIsbn) => {
    const isbnToFetch = (typeof overrideIsbn === "string" ? overrideIsbn : isbn).trim();
    if (!isbnToFetch) return;
    setFetching(true);
    setNotFound(false);
    setFetchError(null);
    try {
      // Clean ISBN before sending (remove dashes, spaces)
      const cleanIsbn = isbnToFetch.replace(/[^0-9Xx]/g, '');
      const res = await api.functions.invoke('lookupBook', { isbn: cleanIsbn });
      const data = res.data;
      if (data?.found) {
        setForm({
          title: data.title || "",
          author: data.author || "",
          description: data.description || "",
          cover_image: data.cover_image || "",
          published_year: data.published_year || "",
          publisher: data.publisher || "",
          pages: data.pages ? String(data.pages) : "",
          language: data.language || "",
          subjects: data.subjects || [],
          edition: data.edition || "",
          binding: data.binding || "",
        });
      } else {
        setNotFound(true);
        setFetchError(t("No book found for this ISBN. You can fill in the details manually below."));
      }
    } catch (e) {
      setFetchError(t("Something went wrong looking up this ISBN. Please try again or fill in manually."));
    }
    setFetching(false);
  };

  // Auto-lookup cover image via ISBNdb title/author search
  const lookupCoverByTitle = async () => {
    if (!form.title.trim()) return;
    setLookingUpCover(true);
    const res = await api.functions.invoke('lookupBook', { title: form.title, author: form.author });
    if (res.data?.found && res.data?.cover_image) {
      setForm(f => ({ ...f, cover_image: res.data.cover_image }));
    }
    setLookingUpCover(false);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const { file_url } = await api.integrations.Core.UploadFile({ file });
    setForm(f => ({ ...f, cover_image: file_url }));
    setUploadingPhoto(false);
  };

  const handleSave = async (allowDuplicate = false) => {
    if (!form.title.trim()) {
      console.error('Cannot save: title is empty');
      alert(t("Please enter a book title."));
      return;
    }
    if (!libraryId) {
      console.error('Cannot save: libraryId is missing');
      alert(t("No library selected. Please create a library first."));
      return;
    }
    console.log('=== DEBUG: Saving book ===');
    console.log('libraryId:', libraryId);
    console.log('isbn:', isbn);
    console.log('form:', form);
    console.log('loanable:', loanable);
    setSaving(true);
    try {
      // Verify user is authenticated
      const user = await api.auth.me();
      if (!user) {
        alert(t("You must be logged in to add books. Please log in and try again."));
        setSaving(false);
        return;
      }
      // If no cover image set and we have a title, try to auto-fetch one via ISBNdb
      let finalForm = { ...form };
      if (!finalForm.cover_image && finalForm.title) {
        const res = await api.functions.invoke('lookupBook', { title: finalForm.title, author: finalForm.author }).catch(() => null);
        if (res?.data?.found && res?.data?.cover_image) {
          finalForm.cover_image = res.data.cover_image;
        }
      }
      // Clean up empty fields and ensure proper types
      const cleanForm = {};
      Object.keys(finalForm).forEach(key => {
        const value = finalForm[key];
        if (value === "" || value === null || value === undefined) {
          // Skip empty fields
          return;
        }
        if (key === "pages") {
          cleanForm.pages = parseInt(value, 10) || undefined;
        } else {
          cleanForm[key] = value;
        }
      });
      const qrId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const bookData = {
        library_id: libraryId,
        isbn: isbn.trim() ? isbn.replace(/[^0-9Xx]/g, '') : undefined,
        ...cleanForm,
        status: loanable ? "available" : "personal",
        qr_code_id: qrId,
      };
      console.log('Creating book with data:', bookData);
      const res = await api.functions.invoke('createBook', { bookData, allowDuplicate });
      const book = res?.data?.book;
      if (!book) {
        throw new Error(res?.data?.error || t("Book was not created"));
      }
      console.log('Book created successfully:', book);
      onAdded(book);
    } catch (error) {
      // 409 = a book with this ISBN already exists in the library. Ask the user
      // whether it's a duplicate or a genuine second copy.
      if (error?.response?.status === 409 && error?.response?.data?.duplicate) {
        setDuplicatePrompt({ existingTitle: error.response.data.existingTitle });
        setSaving(false);
        return;
      }
      console.error('=== DEBUG: Failed to save book ===');
      console.error('Full error:', error);
      console.error('Error response:', error?.response);
      console.error('Error data:', error?.response?.data);
      console.error('Error status:', error?.response?.status);
      const errorMsg = error?.response?.data?.message || error?.message || t("Unknown error");
      const errorDetails = JSON.stringify(error?.response?.data, null, 2);
      alert(t("Failed to save book.\n\nError: {errorMsg}\nStatus: {status}\n\nDetails: {errorDetails}\n\nPlease contact support if this persists.", { errorMsg, status: error?.response?.status || 'N/A', errorDetails }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4">
      <div className="relative bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-md h-[100dvh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0 safe-top sm:pt-3">
          <h2 className="font-fraunces text-lg font-medium">{t("Add a Book")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-11 w-11 -me-2 rounded-full" aria-label={t("Close")}>
            <X className="w-6 h-6" />
          </Button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto flex-1">
          {/* Barcode scanner or manual ISBN entry */}
          {!form.title && (
            <div className="flex flex-col gap-3 py-2">
              {!isbn && (
                <>
                  <Button
                    onClick={() => setShowScanner(true)}
                    className="w-full h-14 text-base gap-3 bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={fetching}
                  >
                    {fetching
                      ? <><Loader2 className="w-5 h-5 animate-spin" /> {t("Looking up book…")}</>
                      : <><ScanLine className="w-5 h-5" /> {t("Scan Barcode")}</>
                    }
                  </Button>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border"></div></div>
                    <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">{t("or")}</span></div>
                  </div>
                </>
              )}
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Enter ISBN")}</Label>
                <div className="flex gap-2">
                  <Input
                    value={isbn}
                    onChange={(e) => { setIsbn(e.target.value); setFetchError(null); setNotFound(false); }}
                    placeholder={t("e.g. {example}", { example: "9780140449136" })}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fetchByISBN(); } }}
                  />
                  <Button variant="outline" onClick={fetchByISBN} disabled={fetching || !isbn.trim()} className="shrink-0">
                    {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  </Button>
                </div>
                {notFound && <p className="text-xs text-amber-600 mt-1.5">{t("No book found. You can fill in details manually below.")}</p>}
              </div>
            </div>
          )}

          {/* After scan/lookup — show error if any */}
          {fetchError && (
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-2">{fetchError}</p>
          )}

          {/* Cover preview + upload */}
          <div className="flex gap-3 items-start">
            <div className="w-16 h-22 rounded-lg border border-border bg-accent flex items-center justify-center shrink-0 overflow-hidden">
              {form.cover_image
                ? <img src={form.cover_image} alt={t("cover")} className="w-full h-full object-cover" />
                : <span className="text-2xl">📖</span>
              }
            </div>
            <div className="flex flex-col gap-2 flex-1">
              <Label className="text-xs text-muted-foreground block">{t("Cover Image")}</Label>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs w-full"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
              >
                {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {uploadingPhoto ? t("Uploading…") : t("Take / Upload Photo")}
              </Button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </div>
          </div>

          {/* Fields */}
          {[
            { key: "title", label: t("Title *"), placeholder: t("Book title") },
            { key: "author", label: t("Author"), placeholder: t("Author name") },
            { key: "published_year", label: t("Published"), placeholder: t("Year") },
          ].map(({ key, label, placeholder }) => (
            <div key={key}>
              <Label className="text-xs text-muted-foreground mb-1.5 block">{label}</Label>
              <Input
                value={form[key]}
                onChange={(e) => {
                  setForm({ ...form, [key]: e.target.value });
                  // Clear error message when user starts typing manually
                  if (fetchError) setFetchError(null);
                  if (notFound) setNotFound(false);
                }}
                placeholder={placeholder}
              />
            </div>
          ))}

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Description")}</Label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={t("Short description...")}
              rows={2}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Loan availability toggle */}
          <div className="bg-muted/40 rounded-xl p-3">
            <Label className="text-xs text-muted-foreground mb-2 block font-medium">{t("Availability")}</Label>
            <div className="flex gap-2">
              <button
                onClick={() => setLoanable(true)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                  loanable
                    ? "bg-green-50 border-green-300 text-green-700"
                    : "bg-background border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {t("📤 Available to borrow")}
              </button>
              <button
                onClick={() => setLoanable(false)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                  !loanable
                    ? "bg-primary/10 border-primary/30 text-primary"
                    : "bg-background border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {t("📖 Currently reading")}
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {loanable
                ? t("Friends can see and request to borrow this book.")
                : t("This book stays on your shelf marked as reading — friends can see it, but it won't be available to borrow until you're done.")}
            </p>
          </div>
        </div>

        {duplicatePrompt && (
          <div className="absolute inset-0 bg-card/95 backdrop-blur-sm z-10 flex items-center justify-center p-4 rounded-t-2xl sm:rounded-2xl">
            <div className="text-center max-w-xs">
              <div className="text-3xl mb-3">📚</div>
              <h3 className="font-fraunces text-lg font-medium mb-2">{t("Already on this shelf")}</h3>
              <p className="text-sm text-muted-foreground mb-5">
                {rich("You already have <0>\"{existingTitle}\"</0> with this ISBN at this location. Do you have a second copy, or is this a duplicate?", { existingTitle: duplicatePrompt.existingTitle }, [<strong />])}
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  onClick={() => { setDuplicatePrompt(null); handleSave(true); }}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {t("I have a second copy — add it")}
                </Button>
                <Button variant="outline" onClick={() => setDuplicatePrompt(null)}>
                  {t("It's a duplicate — cancel")}
                </Button>
              </div>
            </div>
          </div>
        )}

        {showScanner && (
          <BarcodeScanner
            onScanned={(code) => {
              setIsbn(code);
              setFetchError(null);
              setNotFound(false);
              setShowScanner(false);
              fetchByISBN(code);
            }}
            onClose={() => {
              setShowScanner(false);
            }}
          />
        )}

        <div className="flex gap-2 px-4 py-3 border-t border-border shrink-0">
          <Button variant="outline" onClick={onClose} className="flex-1">{t("Cancel")}</Button>
          <Button
            onClick={() => handleSave()}
            disabled={saving || !form.title.trim()}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Add to Shelf")}
          </Button>
        </div>
      </div>
    </div>
  );
}