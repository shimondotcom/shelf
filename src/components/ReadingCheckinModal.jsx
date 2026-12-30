import { useState } from "react";
import { X, Loader2, BookOpen, Share2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import StarRating from "@/components/StarRating";
import { t } from "@/i18n";

// A gentle "still reading?" check-in for a book the owner marked as currently reading.
// They can keep reading (which snoozes the reminder), or mark it available to borrow.
// Either way they can optionally leave a star rating for how they liked it.
export default function ReadingCheckinModal({ book, onUpdated, onClose }) {
  const [rating, setRating] = useState(book.personal_rating || 0);
  const [saving, setSaving] = useState(null); // "keep" | "available" | null
  const [error, setError] = useState(null);

  const nowIso = () => new Date().toISOString();

  const handleKeepReading = async () => {
    setSaving("keep");
    setError(null);
    try {
      const updated = await api.entities.Book.update(book.id, {
        personal_last_checkin: nowIso(),
        ...(rating ? { personal_rating: rating } : {}),
      });
      onUpdated?.(updated);
      onClose?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
      setSaving(null);
    }
  };

  const handleMakeAvailable = async () => {
    setSaving("available");
    setError(null);
    try {
      const updated = await api.entities.Book.update(book.id, {
        status: "available",
        status_updated_at: nowIso(),
        personal_last_checkin: nowIso(),
        ...(rating ? { personal_rating: rating } : {}),
      });
      onUpdated?.(updated);
      onClose?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
      setSaving(null);
    }
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <h2 className="font-fraunces text-xl font-medium">{t("Still reading?")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="min-touch"><X className="w-4 h-4" /></Button>
        </div>

        <div className="window-body p-5 space-y-5">
          <div className="flex gap-3 items-center">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-12 h-16 rounded object-cover shrink-0" />
            ) : (
              <div className="w-12 h-16 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
            )}
            <div>
              <p className="font-medium text-sm leading-snug"><bdi>{book.title}</bdi></p>
              {book.author && <p className="text-xs text-muted-foreground"><bdi>{book.author}</bdi></p>}
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            {t("You marked this as currently reading a while ago. Finished with it? Make it available so friends can borrow it.")}
          </p>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("How are you liking it? (optional)")}</Label>
            <StarRating value={rating} onChange={setRating} />
          </div>

          {error && (
            <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 p-5 border-t border-border shrink-0">
          <Button
            onClick={handleMakeAvailable}
            disabled={!!saving}
            className="w-full min-touch bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
          >
            {saving === "available" ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Share2 className="w-4 h-4" /> {t("Make available to borrow")}</>}
          </Button>
          <Button
            variant="outline"
            onClick={handleKeepReading}
            disabled={!!saving}
            className="w-full min-touch gap-2"
          >
            {saving === "keep" ? <Loader2 className="w-4 h-4 animate-spin" /> : <><BookOpen className="w-4 h-4" /> {t("Still reading it")}</>}
          </Button>
        </div>
      </div>
    </div>
  );
}