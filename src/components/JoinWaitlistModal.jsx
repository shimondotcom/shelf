import { useState, useEffect } from "react";
import { X, Loader2, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export default function JoinWaitlistModal({ book, onClose, onJoined }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  // Prefill for logged-in visitors.
  useEffect(() => {
    base44.auth.me().then((u) => {
      if (u?.email) setEmail(u.email);
      if (u?.full_name) setName(u.full_name);
    }).catch(() => {});
  }, []);

  const handleJoin = async () => {
    if (!email.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await base44.functions.invoke("joinWaitlist", {
        book_id: book.id,
        name: name.trim() || null,
        email: email.trim(),
      });
      setDone(true);
    } catch (e) {
      console.error("Failed to join waitlist:", e);
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">{done ? "You're on the list!" : "Join Waitlist"}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        {done ? (
          <div className="p-6 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <p className="text-sm text-muted-foreground mb-5">
              We'll email <strong className="text-foreground">{email}</strong> as soon as{" "}
              <strong className="text-foreground">"{book.title}"</strong> is returned and available to borrow.
            </p>
            <Button onClick={() => { onJoined?.(); onClose(); }} className="bg-primary text-primary-foreground hover:bg-primary/90 w-full">
              Done
            </Button>
          </div>
        ) : (
          <>
            <div className="p-5 space-y-4">
              <div className="flex gap-3 items-center">
                {book.cover_image ? (
                  <img src={book.cover_image} alt={book.title} className="w-10 h-14 rounded object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-14 bg-accent rounded flex items-center justify-center text-xl shrink-0">📖</div>
                )}
                <div>
                  <p className="font-medium text-sm leading-snug">{book.title}</p>
                  {book.author && <p className="text-xs text-muted-foreground">{book.author}</p>}
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
                This book is currently out on loan. Join the waitlist and we'll notify you the moment it's returned.
              </div>

              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Your Name (optional)</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Your Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" />
              </div>

              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>

            <div className="flex gap-2 p-5 border-t border-border">
              <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
              <Button
                onClick={handleJoin}
                disabled={saving || !email.trim()}
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Join Waitlist"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}