import { useState } from "react";
import { X, Search, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export default function AddBookModal({ libraryId, onAdded, onClose }) {
  const [isbn, setIsbn] = useState("");
  const [fetching, setFetching] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "", author: "", description: "", cover_image: "", published_year: "",
    requires_approval: false,
  });

  const fetchByISBN = async () => {
    if (!isbn.trim()) return;
    setFetching(true);
    setNotFound(false);
    const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn.trim()}&format=json&jscmd=data`);
    const data = await res.json();
    const key = `ISBN:${isbn.trim()}`;
    if (data[key]) {
      const book = data[key];
      const notes = book.notes;
      const description = typeof notes === "string" ? notes : notes?.value || book.subjects?.[0]?.name || "";
      setForm({
        title: book.title || "",
        author: book.authors?.[0]?.name || "",
        description,
        cover_image: book.cover?.large || book.cover?.medium || "",
        published_year: book.publish_date || "",
        requires_approval: false,
      });
    } else {
      setNotFound(true);
    }
    setFetching(false);
  };

  const handleSave = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    const qrId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const book = await base44.entities.Book.create({
      library_id: libraryId,
      isbn: isbn.trim(),
      ...form,
      status: "available",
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
            {notFound && <p className="text-xs text-destructive mt-1">No book found for this ISBN. Fill in the details manually.</p>}
          </div>

          {/* Preview */}
          {form.cover_image && (
            <img src={form.cover_image} alt="cover" className="h-28 rounded-lg object-cover" />
          )}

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

          <div className="flex items-center justify-between py-2 border-t border-border">
            <div>
              <p className="text-sm font-medium">Requires approval</p>
              <p className="text-xs text-muted-foreground">You'll approve borrowing requests manually</p>
            </div>
            <Switch
              checked={form.requires_approval}
              onCheckedChange={(v) => setForm({ ...form, requires_approval: v })}
            />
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