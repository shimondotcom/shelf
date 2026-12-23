import { useState } from "react";
import { UserPlus, Loader2, Check } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

export default function OnboardingStep3Friends({ user, libraryId, onFinish }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [invited, setInvited] = useState([]);
  const [error, setError] = useState("");

  const sendInviteEmail = async (recipientEmail) => {
    let bookPreviews = [];
    if (libraryId) {
      const books = await api.entities.Book.filter({ library_id: libraryId }, "-created_date", 6);
      bookPreviews = books.slice(0, 6).map((b) => ({
        title: b.title,
        author: b.author,
        cover_image: b.cover_image,
      }));
    }
    await api.functions.invoke("sendShelfInviteEmail", {
      to: recipientEmail,
      sender_name: user.full_name,
      library_name: "",
      book_previews: bookPreviews,
      total_books: bookPreviews.length,
      available_books: bookPreviews.length,
      shelf_url: window.location.origin,
    });
  };

  const sendInvite = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || trimmed === user.email) return;
    if (invited.includes(trimmed)) {
      setError(t("Already invited."));
      return;
    }
    setSending(true);
    setError("");
    await api.entities.Connection.create({
      requester_email: user.email,
      requester_name: user.full_name,
      recipient_email: trimmed,
      status: "accepted",
    });

    // Send invitation email with sample books
    sendInviteEmail(trimmed);

    setInvited((prev) => [...prev, trimmed]);
    setEmail("");
    setSending(false);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-fraunces text-2xl font-medium mb-1">{t("Invite your friends")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("Add friends by email so they can see your shelf and borrow books. They'll get a connection request when they join.")}
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 mb-4">
        <label className="text-xs text-muted-foreground mb-1.5 block">{t("Friend's email address")}</label>
        <div className="flex gap-2">
          <Input
            type="email"
            placeholder="friend@example.com"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(""); }}
            onKeyDown={(e) => e.key === "Enter" && sendInvite()}
          />
          <Button
            onClick={sendInvite}
            disabled={sending || !email.trim()}
            className="shrink-0 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            {t("Invite")}
          </Button>
        </div>
        {error && <p className="text-xs text-destructive mt-1">{error}</p>}
      </div>

      {invited.length > 0 && (
        <div className="mb-6 space-y-2">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{t("Invites sent ({count})", { count: invited.length })}</p>
          {invited.map((e) => (
            <div key={e} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-2.5">
              <div className="w-7 h-7 rounded-full bg-accent flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                {e.charAt(0).toUpperCase()}
              </div>
              <p className="text-sm flex-1 truncate">{e}</p>
              <span className="flex items-center gap-1 text-xs text-green-600 font-medium shrink-0">
                <Check className="w-3.5 h-3.5" /> {t("Sent")}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-3">
        <Button variant="ghost" onClick={onFinish} className="text-muted-foreground">
          {t("Skip for now")}
        </Button>
        <Button onClick={onFinish} className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90">
          {t("Go to My Library 🎉")}
        </Button>
      </div>
    </div>
  );
}