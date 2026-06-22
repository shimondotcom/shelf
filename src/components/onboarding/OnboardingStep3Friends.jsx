import { useState } from "react";
import { UserPlus, Loader2, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function OnboardingStep3Friends({ user, libraryId, onFinish }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [invited, setInvited] = useState([]);
  const [error, setError] = useState("");

  const sendInviteEmail = async (recipientEmail) => {
    let sampleTitles = [];
    if (libraryId) {
      const books = await base44.entities.Book.filter({ library_id: libraryId }, "-created_date", 5);
      sampleTitles = books.slice(0, 3).map((b) => b.title);
    }
    const sampleHtml = sampleTitles.length > 0
      ? `<p style="color:#555;margin:12px 0 4px;">A few books on their shelf:</p><ul style="margin:0;padding-left:20px;color:#333;">${sampleTitles.map((t) => `<li>${t}</li>`).join("")}</ul>`
      : "";
    await base44.integrations.Core.SendEmail({
      to: recipientEmail,
      subject: `${user.full_name} is sharing their library with you on Shelf`,
      body: `<div style="font-family:Georgia,serif;max-width:480px;margin:auto;padding:24px;">
        <h2 style="color:#6b3a1f;margin-bottom:8px;">📚 ${user.full_name} wants to share books with you</h2>
        <p style="color:#555;line-height:1.6;">${user.full_name} has invited you to connect on <strong>Shelf</strong> — a private app for lending books to friends.</p>
        ${sampleHtml}
        <p style="margin-top:20px;"><a href="${window.location.origin}" style="background:#6b3a1f;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;display:inline-block;">View their shelf →</a></p>
        <p style="color:#aaa;font-size:12px;margin-top:24px;">You'll need to sign up to browse their collection and send a borrow request.</p>
      </div>`,
    });
  };

  const sendInvite = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || trimmed === user.email) return;
    if (invited.includes(trimmed)) {
      setError("Already invited.");
      return;
    }
    setSending(true);
    setError("");
    await base44.entities.Connection.create({
      requester_email: user.email,
      requester_name: user.full_name,
      recipient_email: trimmed,
      status: "pending",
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
        <h1 className="font-fraunces text-2xl font-medium mb-1">Invite your friends</h1>
        <p className="text-muted-foreground text-sm">
          Add friends by email so they can see your shelf and borrow books. They'll get a connection request when they join.
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 mb-4">
        <label className="text-xs text-muted-foreground mb-1.5 block">Friend's email address</label>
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
            Invite
          </Button>
        </div>
        {error && <p className="text-xs text-destructive mt-1">{error}</p>}
      </div>

      {invited.length > 0 && (
        <div className="mb-6 space-y-2">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Invites sent ({invited.length})</p>
          {invited.map((e) => (
            <div key={e} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-2.5">
              <div className="w-7 h-7 rounded-full bg-accent flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                {e.charAt(0).toUpperCase()}
              </div>
              <p className="text-sm flex-1 truncate">{e}</p>
              <span className="flex items-center gap-1 text-xs text-green-600 font-medium shrink-0">
                <Check className="w-3.5 h-3.5" /> Sent
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-3">
        <Button variant="ghost" onClick={onFinish} className="text-muted-foreground">
          Skip for now
        </Button>
        <Button onClick={onFinish} className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90">
          Go to My Library 🎉
        </Button>
      </div>
    </div>
  );
}