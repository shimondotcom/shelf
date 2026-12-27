import { useState } from "react";
import { Loader2, Search, CheckCircle2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rich, t } from "@/i18n";

export default function RegisterBookViaQR({ qrId, libraryId, onRegistered }) {
  const [isbn, setIsbn] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [bookData, setBookData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleLookup = async () => {
    if (!isbn.trim()) return;
    setLookingUp(true);
    setError("");
    setBookData(null);

    // Google Books works without a key at a lower quota; set VITE_GOOGLE_BOOKS_API_KEY to raise it.
    const key = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY;
    const res = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn.trim())}${key ? `&key=${key}` : ""}`
    );
    const data = await res.json();
    const item = data.items?.[0]?.volumeInfo;

    if (!item) {
      setError(t("No book found for that ISBN. Try entering the details manually."));
      setBookData({ title: "", author: "", description: "", cover_image: "", published_year: "", isbn: isbn.trim() });
    } else {
      setBookData({
        title: item.title || "",
        author: item.authors?.[0] || "",
        description: item.description || "",
        cover_image: item.imageLinks?.thumbnail?.replace("http://", "https://") || "",
        published_year: item.publishedDate?.slice(0, 4) || "",
        isbn: isbn.trim(),
      });
    }
    setLookingUp(false);
  };

  const handleSave = async () => {
    if (!bookData?.title?.trim()) return;
    setSaving(true);
    setError("");
    try {
      const { data } = await api.functions.invoke("createBook", {
        allowDuplicate: true,
        bookData: {
          library_id: libraryId,
          qr_code_id: qrId,
          title: bookData.title,
          author: bookData.author,
          description: bookData.description,
          cover_image: bookData.cover_image,
          published_year: bookData.published_year,
          isbn: bookData.isbn,
          status: "available",
        },
      });
      onRegistered(data.book);
    } catch (e) {
      console.error("Failed to register the sticker", e);
      setError(t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
      <div className="max-w-sm w-full">
        <div className="text-center mb-6">
          <div className="text-4xl mb-1">📚</div>
          <p className="font-fraunces text-lg text-primary">Shelf</p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="text-center">
            <div className="text-3xl mb-2">🏷️</div>
            <h1 className="font-fraunces text-xl font-medium mb-1">{t("Register this sticker")}</h1>
            <p className="text-muted-foreground text-sm">
              {t("Enter the ISBN from the back of the book to link it to this QR sticker.")}
            </p>
          </div>

          {/* ISBN input */}
          {!bookData && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder={t("e.g. {example}", { example: "9780140283334" })}
                  onKeyDown={(e) => e.key === "Enter" && handleLookup()}
                  className="flex-1"
                />
                <Button onClick={handleLookup} disabled={lookingUp || !isbn.trim()} className="bg-primary text-primary-foreground hover:bg-primary/90 shrink-0">
                  {lookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                </Button>
              </div>
              {error && <p className="text-xs text-destructive">{error}</p>}
              <p className="text-xs text-muted-foreground">{t("The ISBN is usually on the back cover near the barcode (10 or 13 digits).")}</p>
            </div>
          )}

          {/* Book preview + confirm */}
          {bookData && (
            <div className="space-y-4">
              <div className="flex gap-3 items-start bg-accent/40 rounded-xl p-3">
                {bookData.cover_image ? (
                  <img src={bookData.cover_image} alt={bookData.title} className="w-12 rounded object-cover shrink-0" />
                ) : (
                  <div className="w-12 h-16 bg-muted rounded flex items-center justify-center shrink-0 text-lg">📖</div>
                )}
                <div className="flex-1 min-w-0">
                  <Input
                    value={bookData.title}
                    onChange={(e) => setBookData(d => ({ ...d, title: e.target.value }))}
                    placeholder={t("Book title")}
                    className="mb-1.5 h-7 text-sm font-medium"
                  />
                  <Input
                    value={bookData.author}
                    onChange={(e) => setBookData(d => ({ ...d, author: e.target.value }))}
                    placeholder={t("Author")}
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                {rich("Will be added to <0>{name}</0> as available", { name: t("My shelf") }, [<strong className="text-foreground" />])}
              </div>

              <Button
                onClick={handleSave}
                disabled={saving || !bookData.title.trim()}
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Add Book to My Library")}
              </Button>
              <Button variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => setBookData(null)}>
                {t("Try a different ISBN")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}