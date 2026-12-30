import { useState } from "react";
import { X, Loader2, Users } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { rich, t } from "@/i18n";

export default function WaitlistModal({ book, onJoined, onClose }) {
  const { user } = useAuth();
  const [joining, setJoining] = useState(false);
  const [alreadyJoined, setAlreadyJoined] = useState(false);

  const handleJoinWaitlist = async () => {
    setJoining(true);
    try {
      await api.entities.Waitlist.create({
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
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            <h2 className="font-fraunces text-xl font-medium">{t("Join Waitlist")}</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="window-body p-5 space-y-4">
          <div className="flex gap-3 items-center">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-12 h-16 rounded object-cover shrink-0" />
            ) : (
              <div className="w-12 h-16 bg-accent rounded flex items-center justify-center text-2xl shrink-0">📖</div>
            )}
            <div>
              <p className="font-medium text-sm leading-snug"><bdi>{book.title}</bdi></p>
              {book.author && <p className="text-xs text-muted-foreground"><bdi>{book.author}</bdi></p>}
            </div>
          </div>

          {alreadyJoined ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800">
              {t("✓ You're on the list! We'll notify you when this book becomes available.")}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {t("This book is currently checked out. Join the waitlist to be notified when it's available.")}
              </p>
              <div className="bg-accent/50 border border-border rounded-lg p-3 text-sm">
                {rich("<0>First in line:</0> You'll be next to borrow this book once it's returned.", {}, [<strong />])}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border shrink-0">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={alreadyJoined}>
            {alreadyJoined ? t("You're on the list") : t("Cancel")}
          </Button>
          {!alreadyJoined && (
            <Button
              onClick={handleJoinWaitlist}
              disabled={joining}
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Join Waitlist")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}