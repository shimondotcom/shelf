import { useState } from "react";
import { X, Loader2, Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";

export default function WaitlistModal({ book, onJoined, onClose }) {
  const { user } = useAuth();
  const [joining, setJoining] = useState(false);
  const [alreadyJoined, setAlreadyJoined] = useState(false);

  const handleJoinWaitlist = async () => {
    setJoining(true);
    try {
      await base44.entities.Waitlist.create({
        book_id: book.id,
        book_title: book.title,
        library_id: book.library_id,
        name: user?.full_name || "",
        email: user?.email || "",
        notified: false,
      });
      setAlreadyJoined(true);
      onJoined?.();
    } catch (error) {
      console.error("Failed to join waitlist:", error);
    }
    setJoining(false);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            <h2 className="font-fraunces text-xl font-medium">Join Waitlist</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-3 items-center">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-12 h-16 rounded object-cover shrink-0" />
            ) : (
              <div className="w-12 h-16 bg-accent rounded flex items-center justify-center text-2xl shrink-0">📖</div>
            )}
            <div>
              <p className="font-medium text-sm leading-snug">{book.title}</p>
              {book.author && <p className="text-xs text-muted-foreground">{book.author}</p>}
            </div>
          </div>

          {alreadyJoined ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800">
              ✓ You're on the list! We'll notify you when this book becomes available.
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                This book is currently checked out. Join the waitlist to be notified when it's available.
              </p>
              <div className="bg-accent/50 border border-border rounded-lg p-3 text-sm">
                <strong>First in line:</strong> You'll be next to borrow this book once it's returned.
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={alreadyJoined}>
            {alreadyJoined ? "You're on the list" : "Cancel"}
          </Button>
          {!alreadyJoined && (
            <Button
              onClick={handleJoinWaitlist}
              disabled={joining}
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : "Join Waitlist"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}