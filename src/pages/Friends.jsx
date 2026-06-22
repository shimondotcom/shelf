import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { UserPlus, Check, X, Users, ArrowLeft, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function Friends() {
  const { user, isLoadingAuth } = useAuth();
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sentMsg, setSentMsg] = useState("");

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  const load = async () => {
    setLoading(true);
    const all = await base44.entities.Connection.list("-created_date", 200);
    // Only mine
    const mine = all.filter(
      (c) => c.requester_email === user.email || c.recipient_email === user.email
    );
    setConnections(mine);
    setLoading(false);
  };

  const sendRequest = async () => {
    if (!inviteEmail.trim() || inviteEmail.trim() === user.email) return;
    setSending(true);
    setSentMsg("");
    // Check not already connected
    const exists = connections.find(
      (c) =>
        (c.requester_email === user.email && c.recipient_email === inviteEmail.trim()) ||
        (c.recipient_email === user.email && c.requester_email === inviteEmail.trim())
    );
    if (exists) {
      setSentMsg("Already connected or request pending.");
      setSending(false);
      return;
    }
    const conn = await base44.entities.Connection.create({
      requester_email: user.email,
      requester_name: user.full_name,
      recipient_email: inviteEmail.trim(),
      status: "pending",
    });

    // Send invitation email with sample books
    const libs = await base44.entities.Library.filter({ owner_email: user.email });
    if (libs.length > 0) {
      const books = await base44.entities.Book.filter({ library_id: libs[0].id }, "-created_date", 5);
      const sampleTitles = books.slice(0, 3).map((b) => b.title);
      const sampleHtml = sampleTitles.length > 0
        ? `<p style="color:#555;margin:12px 0 4px;">A few books on their shelf:</p><ul style="margin:0;padding-left:20px;color:#333;">${sampleTitles.map((t) => `<li>${t}</li>`).join("")}</ul>`
        : "";
      await base44.integrations.Core.SendEmail({
        to: inviteEmail.trim(),
        subject: `${user.full_name} is sharing their library with you on Shelf`,
        body: `<div style="font-family:Georgia,serif;max-width:480px;margin:auto;padding:24px;">
          <h2 style="color:#6b3a1f;margin-bottom:8px;">📚 ${user.full_name} wants to share books with you</h2>
          <p style="color:#555;line-height:1.6;">${user.full_name} has invited you to connect on <strong>Shelf</strong> — a private app for lending books to friends.</p>
          ${sampleHtml}
          <p style="margin-top:20px;"><a href="${window.location.origin}" style="background:#6b3a1f;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;display:inline-block;">View their shelf →</a></p>
          <p style="color:#aaa;font-size:12px;margin-top:24px;">You'll need to sign up to browse their collection and send a borrow request.</p>
        </div>`,
      });
    }

    setInviteEmail("");
    setSentMsg("Invite sent!");
    setSending(false);
    load();
  };

  const respond = async (conn, status) => {
    await base44.entities.Connection.update(conn.id, { status });
    load();
  };

  const remove = async (conn) => {
    await base44.entities.Connection.delete(conn.id);
    load();
  };

  if (isLoadingAuth || !user) return null;

  const incoming = connections.filter(
    (c) => c.recipient_email === user.email && c.status === "pending"
  );
  const friends = connections.filter((c) => c.status === "accepted");
  const outgoing = connections.filter(
    (c) => c.requester_email === user.email && c.status === "pending"
  );

  const friendName = (c) =>
    c.requester_email === user.email
      ? c.recipient_name || c.recipient_email
      : c.requester_name || c.requester_email;

  const friendEmail = (c) =>
    c.requester_email === user.email ? c.recipient_email : c.requester_email;

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <Link to="/dashboard">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              <ArrowLeft className="w-4 h-4" /> Dashboard
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-4 py-8 space-y-8">
        <div>
          <h1 className="font-fraunces text-3xl font-medium mb-1 flex items-center gap-2">
            <Users className="w-6 h-6 text-primary" /> Friends
          </h1>
          <p className="text-muted-foreground text-sm">
            Connect with friends to share books privately with each other.
          </p>
        </div>

        {/* Add friend */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <p className="text-sm font-medium mb-3">Add a friend by email</p>
          <div className="flex gap-2">
            <Input
              type="email"
              placeholder="friend@example.com"
              value={inviteEmail}
              onChange={(e) => { setInviteEmail(e.target.value); setSentMsg(""); }}
              onKeyDown={(e) => e.key === "Enter" && sendRequest()}
              className="flex-1"
            />
            <Button onClick={sendRequest} disabled={sending || !inviteEmail.trim()} className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Add
            </Button>
          </div>
          {sentMsg && <p className="text-xs mt-2 text-muted-foreground">{sentMsg}</p>}
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {/* Incoming requests */}
            {incoming.length > 0 && (
              <Section title={`Friend Requests (${incoming.length})`}>
                {incoming.map((c) => (
                  <Row key={c.id}
                    name={c.requester_name || c.requester_email}
                    email={c.requester_email}
                    actions={
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => respond(c, "accepted")} className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90 h-8">
                          <Check className="w-3.5 h-3.5" /> Accept
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => respond(c, "declined")} className="gap-1 h-8">
                          <X className="w-3.5 h-3.5" /> Decline
                        </Button>
                      </div>
                    }
                  />
                ))}
              </Section>
            )}

            {/* Friends */}
            <Section title={`Your Friends (${friends.length})`}>
              {friends.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No friends yet. Send an invite above!</p>
              ) : friends.map((c) => (
                <Row key={c.id}
                  name={friendName(c)}
                  email={friendEmail(c)}
                  badge={<span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Connected</span>}
                  actions={
                    <Button size="sm" variant="ghost" onClick={() => remove(c)} className="h-8 text-muted-foreground hover:text-destructive">
                      Remove
                    </Button>
                  }
                />
              ))}
            </Section>

            {/* Outgoing */}
            {outgoing.length > 0 && (
              <Section title="Pending Sent">
                {outgoing.map((c) => (
                  <Row key={c.id}
                    name={c.recipient_name || c.recipient_email}
                    email={c.recipient_email}
                    badge={<span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">Pending</span>}
                    actions={
                      <Button size="sm" variant="ghost" onClick={() => remove(c)} className="h-8 text-muted-foreground hover:text-destructive">
                        Cancel
                      </Button>
                    }
                  />
                ))}
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">{title}</h2>
      <div className="bg-card border border-border rounded-2xl divide-y divide-border overflow-hidden">
        {children}
      </div>
    </div>
  );
}

function Row({ name, email, badge, actions }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-sm font-medium text-primary shrink-0">
        {(name || email).charAt(0).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{name}</p>
        <p className="text-xs text-muted-foreground truncate">{email}</p>
      </div>
      {badge}
      {actions}
    </div>
  );
}