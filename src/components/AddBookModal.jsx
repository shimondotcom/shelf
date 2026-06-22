import { useState, useRef } from "react";
import { X, Search, Loader2, Camera, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AddBookModal({ libraryId, onAdded, onClose }) {
  const [isbn, setIsbn] = useState("");
  const [fetching, setFetching] = useState(false);
  const [lookingUpCover, setLookingUpCover] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [loanable, setLoanable] = useState(true); // true = available, false = personal
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    title: "", author: "", description: "", cover_image: "", published_year: "",
    publisher: "", pages: "", language: "", subjects: [], edition: "", binding: "",
  });

  const fetchByISBN = async () => {
    if (!isbn.trim()) return;
    setFetching(true);
    setNotFound(false);
    const res = await base44.functions.invoke('lookupBook', { isbn: isbn.trim() });
    const data = res.data;
    if (data?.found) {
      setForm({
        title: data.title || "",
        author: data.author || "",
        description: data.description || "",
        cover_image: data.cover_image || "",
        published_year: data.published_year || "",
        publisher: data.publisher || "",
        pages: data.pages || "",
        language: data.language || "",
        subjects: data.subjects || [],
        edition: data.edition || "",
        binding: data.binding || "",
      });
    } else {
      setNotFound(true);
    }
    setFetching(false);
  };

  // Auto-lookup cover image via title+author using Open Library
  const lookupCoverByTitle = async () => {
    if (!form.title.trim()) return;
    setLookingUpCover(true);
    const query = encodeURIComponent(`${form.title} ${form.author}`.trim());
    const res = await fetch(`https://openlibrary.org/search.json?q=${query}&limit=1&fields=cover_i`);
    const json = await res.json();
    const coverId = json?.docs?.[0]?.cover_i;
    if (coverId) {
      setForm(f => ({ ...f, cover_image: `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` }));
    }
    setLookingUpCover(false);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setForm(f => ({ ...f, cover_image: file_url }));
    setUploadingPhoto(false);
  };

  const handleSave = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    // If no cover image set and we have a title, try to auto-fetch one
    let finalForm = { ...form };
    if (!finalForm.cover_image && finalForm.title) {
      const query = encodeURIComponent(`${finalForm.title} ${finalForm.author}`.trim());
      const res = await fetch(`https://openlibrary.org/search.json?q=${query}&limit=1&fields=cover_i`).catch(() => null);
      if (res?.ok) {
        const json = await res.json();
        const coverId = json?.docs?.[0]?.cover_i;
        if (coverId) finalForm.cover_image = `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`;
      }
    }
    const qrId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const book = await base44.entities.Book.create({
      library_id: libraryId,
      isbn: isbn.trim() || undefined,
      ...finalForm,
      status: loanable ? "available" : "personal",
      qr_code_id: qrId,
    });
    onAdded(book);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">Add a Book</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-4">
          {/* ISBN lookup */}
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Scan or enter ISBN to auto-fill</Label>
            <div className="flex gap-2">
              <Input
                value={isbn}
                onChange={(e) => { setIsbn(e.target.value); setNotFound(false); }}
                placeholder="ISBN (e.g. 9780140449136)"
                onKeyDown={(e) => e.key === "Enter" && fetchByISBN()}
              />
              <Button variant="outline" onClick={fetchByISBN} disabled={fetching} className="shrink-0">
                {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </Button>
            </div>
            {notFound && <p className="text-xs text-destructive mt-1">No book found for this ISBN. Fill in details below.</p>}
          </div>

          {/* Cover preview + upload */}
          <div className="flex gap-3 items-start">
            <div className="w-20 h-28 rounded-lg border border-border bg-accent flex items-center justify-center shrink-0 overflow-hidden">
              {form.cover_image
                ? <img src={form.cover_image} alt="cover" className="w-full h-full object-cover" />
                : <span className="text-2xl">📖</span>
              }
            </div>
            <div className="flex flex-col gap-2 flex-1">
              <Label className="text-xs text-muted-foreground block">Cover Image</Label>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs w-full"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
              >
                {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {uploadingPhoto ? "Uploading…" : "Take / Upload Photo"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs w-full"
                onClick={lookupCoverByTitle}
                disabled={lookingUpCover || !form.title.trim()}
              >
                {lookingUpCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                {lookingUpCover ? "Searching…" : "Find Cover Online"}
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
            { key: "title", label: "Title *", placeholder: "Book title" },
            { key: "author", label: "Author", placeholder: "Author name" },
            { key: "published_year", label: "Published", placeholder: "Year" },
          ].map(({ key, label, placeholder }) => (
            <div key={key}>
              <Label className="text-xs text-muted-foreground mb-1.5 block">{label}</Label>
              <Input
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                placeholder={placeholder}
              />
            </div>
          ))}

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Description</Label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Short description..."
              rows={3}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Loan availability toggle */}
          <div className="bg-muted/40 rounded-xl p-4">
            <Label className="text-xs text-muted-foreground mb-2 block font-medium">Availability</Label>
            <div className="flex gap-2">
              <button
                onClick={() => setLoanable(true)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                  loanable
                    ? "bg-green-50 border-green-300 text-green-700"
                    : "bg-background border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                📤 Available to borrow
              </button>
              <button
                onClick={() => setLoanable(false)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                  !loanable
                    ? "bg-primary/10 border-primary/30 text-primary"
                    : "bg-background border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                🔒 Just for me
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {loanable
                ? "Friends can see and request to borrow this book."
                : "This book is on your shelf for personal tracking only."}
            </p>
          </div>
        </div>

        <div className="flex gap-2 p-5 border-t border-border">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
          <Button
            onClick={handleSave}
            disabled={saving || !form.title.trim()}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add to Shelf"}
          </Button>
        </div>
      </div>
    </div>
  );
}