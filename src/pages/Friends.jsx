import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { UserPlus, Users, ArrowLeft, Loader2, Link2, Copy, Check, ExternalLink, AlertCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/ConfirmDialogProvider";

export default function Friends() {
  const { user, isLoadingAuth } = useAuth();
  const confirm = useConfirm();
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sentMsg, setSentMsg] = useState("");
  const [copied, setCopied] = useState(false);

  const shelfUrl = user?.username ? `${window.location.origin}/shelf/${user.username}` : "";

  const handleCopyLink = async () => {
    if (!shelfUrl) return;
    try {
      await navigator.clipboard.writeText(shelfUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable — ignore silently
    }
  };

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  const load = async () => {
    setLoading(true);
    // Use a backend function (service role) so connections stored with a different
    // email casing aren't hidden by case-sensitive row-level security.
    const res = await base44.functions.invoke("getMyConnections", {});
    setConnections(res?.data?.connections || []);
    setLoading(false);
  };

  const sendRequest = async () => {
    if (!inviteEmail.trim() || inviteEmail.trim() === user.email) return;
    setSending(true);
    setSentMsg("");
    try {
      // Route through a service-role backend function so case-mismatched emails and
      // RLS session edge cases can't silently block the connection from being created.
      const res = await base44.functions.invoke("addConnection", {
        recipient_email: inviteEmail.trim(),
      });
      if (res?.data?.error) {
        setSentMsg(res.data.error);
        setSending(false);
        return;
      }
      if (res?.data?.alreadyExists) {
        setSentMsg("Already connected.");
        setSending(false);
        return;
      }

      setInviteEmail("");
      setSentMsg("Friend added!");
      load();

      // Send invitation email — fully non-blocking, errors don't surface to user
      (async () => {
        try {
          const libs = await base44.entities.Library.filter({ owner_email: user.email });
          if (libs.length > 0) {
            const library = libs[0];
            const allBooks = await base44.entities.Book.filter({ library_id: library.id });
            const recentBooks = allBooks.slice(0, 6);
            const availableCount = allBooks.filter(b => b.status === "available").length;
            const bookPreviews = recentBooks.map(b => ({
              title: b.title,
              author: b.author || "",
              cover_image: b.cover_image || "",
            }));
            const shelfUrl = `${window.location.origin}/shelf/${library.owner_username}/${library.slug}`;
            const inviteUrl = `${window.location.origin}/welcome?invite=1`;
            await base44.functions.invoke("sendShelfInviteEmail", {
              to: inviteEmail.trim(),
              sender_name: user.full_name || user.email,
              library_name: library.name,
              book_previews: bookPreviews,
              total_books: allBooks.length,
              available_books: availableCount,
              shelf_url: shelfUrl,
              invite_url: inviteUrl,
            });
          }
        } catch (err) {
          console.error("Email send failed (non-blocking):", err);
        }
      })();
    } catch (err) {
      console.error("Failed to add friend:", err);
      setSentMsg(`Failed to add friend: ${err.message || "Please try again."}`);
    } finally {
      setSending(false);
    }
  };

  const remove = async (conn) => {
    const ok = await confirm({
      title: "Remove friend?",
      description: `You'll no longer be connected with ${friendName(conn)}, and you won't be able to lend books to each other.`,
      confirmText: "Remove",
    });
    if (!ok) return;
    // Route through a backend function so case-mismatched emails aren't blocked by RLS.
    await base44.functions.invoke("removeConnection", { connectionId: conn.id });
    load();
  };

  if (isLoadingAuth || !user) return null;

  const friends = connections.filter((c) => c.status === "accepted");

  const friendName = (c) =>
    c.requester_email.toLowerCase() === user.email.toLowerCase()
      ? c.recipient_name || c.recipient_email
      : c.requester_name || c.requester_email;

  const friendEmail = (c) =>
    c.requester_email.toLowerCase() === user.email.toLowerCase() ? c.recipient_email : c.requester_email;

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
            <Users className="w-6 h-6 text-primary" /> Share
          </h1>
          <p className="text-muted-foreground text-sm">
            Share your shelf publicly or connect with friends to lend books to each other.
          </p>
        </div>

        {/* Share link */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <p className="text-sm font-medium mb-1 flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-primary" /> Share your shelf
          </p>
          <p className="text-xs text-muted-foreground mb-3">
            Anyone with this link can view your public shelf and request to borrow books.
          </p>
          {user?.username ? (
            <>
              <div className="flex gap-2">
                <Input value={shelfUrl} readOnly className="flex-1 text-muted-foreground" />
                <Button onClick={handleCopyLink} variant="outline" className="gap-1.5 shrink-0">
                  {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <a href={shelfUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="ghost" size="sm" className="mt-2 gap-1.5 text-primary hover:text-primary">
                  <ExternalLink className="w-3.5 h-3.5" /> View public profile
                </Button>
              </a>
            </>
          ) : (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-700">
                Set a username on your{" "}
                <Link to="/profile" className="font-medium underline">profile</Link>{" "}
                to get a shareable link to your public shelf.
              </p>
            </div>
          )}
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
          <p className="text-xs text-muted-foreground mt-3">
            They'll receive an email with a preview of your books and a link to browse your shelf.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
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