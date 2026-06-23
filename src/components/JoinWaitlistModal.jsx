import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export default function JoinWaitlistModal({ book, onClose, onJoined }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);

  const handleJoin = async () => {
    if (!email.trim()) return;
    
    setSaving(true);
    try {
      await base44.entities.Waitlist.create({
        book_id: book.id,
        book_title: book.title,
        library_id: book.library_id,
        name: name.trim() || null,
        email: email.trim(),
        notified: false,
      });
      onJoined?.();
    } catch (error) {
      console.error("Failed to join waitlist:", error);
      alert("Failed to join waitlist. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">Join Waitlist</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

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
            This book is currently with another borrower. Join the waitlist to be notified when it becomes available.
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Your Name (optional)</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Your Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@example.com"
            />
          </div>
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
      </div>
    </div>
  );
}