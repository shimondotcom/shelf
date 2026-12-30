import { useState, useEffect } from "react";
import { X, Loader2, Check } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { rich, t } from "@/i18n";

export default function JoinWaitlistModal({ book, onClose, onJoined }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  // Prefill for logged-in visitors.
  useEffect(() => {
    api.auth.me().then((u) => {
      if (u?.email) setEmail(u.email);
      if (u?.full_name) setName(u.full_name);
    }).catch(() => {});
  }, []);

  const handleJoin = async () => {
    if (!email.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.functions.invoke("joinWaitlist", {
        book_id: book.id,
        name: name.trim() || null,
        email: email.trim(),
      });
      setDone(true);
    } catch (e) {
      console.error("Failed to join waitlist:", e);
      setError(t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <h2 className="font-fraunces text-xl font-medium">{done ? t("You're on the list!") : t("Join Waitlist")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        {done ? (
          <div className="window-body p-6 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <p className="text-sm text-muted-foreground mb-5">
              {rich("We'll email <0>{email}</0> as soon as <1>\"{title}\"</1> is returned and available to borrow.", { email, title: book.title }, [<strong className="text-foreground" />, <strong className="text-foreground" />])}
            </p>
            <Button onClick={() => { onJoined?.(); onClose(); }} className="bg-primary text-primary-foreground hover:bg-primary/90 w-full">
              {t("Done")}
            </Button>
          </div>
        ) : (
          <>
            <div className="window-body p-5 space-y-4">
              <div className="flex gap-3 items-center">
                {book.cover_image ? (
                  <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
                )}
                <div>
                  <p className="font-medium text-sm leading-snug"><bdi>{book.title}</bdi></p>
                  {book.author && <p className="text-xs text-muted-foreground"><bdi>{book.author}</bdi></p>}
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
                {t("This book is currently out on loan. Join the waitlist and we'll notify you the moment it's returned.")}
              </div>

              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Your Name (optional)")}</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Full name")} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Your Email")}</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" />
              </div>

              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>

            <div className="flex gap-2 p-5 border-t border-border shrink-0">
              <Button variant="outline" onClick={onClose} className="flex-1">{t("Cancel")}</Button>
              <Button
                onClick={handleJoin}
                disabled={saving || !email.trim()}
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Join Waitlist")}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}