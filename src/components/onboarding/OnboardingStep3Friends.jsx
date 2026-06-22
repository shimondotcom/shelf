import { useState } from "react";
import { UserPlus, Loader2, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function OnboardingStep3Friends({ user, onFinish }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [invited, setInvited] = useState([]);
  const [error, setError] = useState("");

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