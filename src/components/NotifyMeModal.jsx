import { useState } from "react";
import { X, Bell, Loader2, CheckCircle2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function NotifyMeModal({ book, onClose }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async () => {
    setSaving(true);
    await base44.entities.Waitlist.create({
      book_id: book.id,
      book_title: book.title,
      library_id: book.library_id,
      name,
      email,
      notified: false,
    });
    setDone(true);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium flex items-center gap-2">
            <Bell className="w-4 h-4 text-primary" /> Notify Me
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5">
          {done ? (
            <div className="text-center py-4 space-y-3">
              <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto" />
              <p className="font-medium">You're on the list!</p>
              <p className="text-sm text-muted-foreground">
                We'll email you as soon as <strong>{book.title}</strong> becomes available.
              </p>
              <Button onClick={onClose} className="w-full mt-2">Done</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                <strong className="text-foreground">{book.title}</strong> is currently checked out. Enter your details and we'll notify you when it's back.
              </p>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Your Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Email Address</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <div className="flex gap-2 pt-1">
                <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
                <Button
                  onClick={handleSubmit}
                  disabled={saving || !email.trim()}
                  className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Notify Me"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}