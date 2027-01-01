import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link } from "react-router-dom";
import { UserPlus, Users, ArrowLeft, Loader2, Copy, Check, ExternalLink, AlertCircle } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import AddByPhone from "@/components/AddByPhone";
import FriendRequests from "@/components/FriendRequests";
import SuggestedUsers from "@/components/SuggestedUsers";
import WhatsAppInvite from "@/components/WhatsAppInvite";
import { HeaderDewey } from "@/components/TextDeweyLink";
import { getConnections } from "@/lib/preload";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { rich, t } from "@/i18n";
import { personName, shownEmail } from "@/lib/personName";

export default function Friends() {
  const { user, isLoadingAuth } = useAuth();
  const confirm = useConfirm();
  const [connections, setConnections] = useRemembered("connections", []);
  const [loading, setLoading] = useState(!isRemembered("connections"));
  const [by, setBy] = useState("phone");
  const [inviteEmail, setInviteEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sentMsg, setSentMsg] = useState("");
  const [notJoined, setNotJoined] = useState(null);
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

  const load = async (options) => {
    // Use a backend function (service role) so connections stored with a different
    // email casing aren't hidden by case-sensitive row-level security.
    const { connections: found = [] } = await getConnections(options);
    setConnections(found);
    setLoading(false);
  };

  // After a change, an answer already on its way would be out of date.
  const reload = () => load({ fresh: true });

  const sendRequest = async ({ invite = false } = {}) => {
    if (!inviteEmail.trim() || inviteEmail.trim() === user.email) return;
    setSending(true);
    setSentMsg("");
    setNotJoined(null);
    try {
      // Route through a service-role backend function so case-mismatched emails and
      // RLS session edge cases can't silently block the connection from being created.
      const res = await api.functions.invoke("addConnection", {
        recipient_email: inviteEmail.trim(),
        invite,
      });
      if (res?.data?.error) {
        setSentMsg(res.data.error);
        setSending(false);
        return;
      }
      if (res?.data?.not_joined) {
        setNotJoined(res.data);
        setSending(false);
        return;
      }
      if (res?.data?.alreadyExists) {
        setSentMsg(t("Already connected."));
        setSending(false);
        return;
      }

      setInviteEmail("");
      setSentMsg({
        accepted: t("Friend added!"),
        waiting: t("You've already asked them. You'll be connected when they accept."),
      }[res?.data?.status] || t("Request sent. You'll be connected when they accept."));
      reload();
      // The invite email is now sent server-side by addConnection so it delivers
      // reliably regardless of the browser session.
    } catch (err) {
      console.error("Failed to add friend:", err);
      setSentMsg(t("Failed to add friend: {message}", { message: err.message || t("Please try again.") }));
    } finally {
      setSending(false);
    }
  };

  const remove = async (conn) => {
    const ok = await confirm({
      title: t("Remove friend?"),
      description: t("You'll no longer be connected with {name}, and you won't be able to lend books to each other.", { name: friendName(conn) }),
      confirmText: t("Remove"),
    });
    if (!ok) return;
    // Route through a backend function so case-mismatched emails aren't blocked by RLS.
    await api.functions.invoke("removeConnection", { connectionId: conn.id });
    reload();
  };

  if (isLoadingAuth || !user) return null;

  const cancel = async (conn) => {
    const sure = await confirm({
      title: t("Cancel your request?"), description: t("{name} won't be able to accept it anymore.", { name: friendName(conn) }),
      confirmText: t("Cancel request"), cancelText: t("Keep Request"),
    });
    if (!sure) return;
    await api.functions.invoke("removeConnection", { connectionId: conn.id });
    reload();
  };

  const friends = connections.filter((c) => c.status === "accepted");
  const asked = connections.filter((c) => c.status === "pending" && c.requester_email.toLowerCase() === user.email.toLowerCase());

  const friendName = (c) =>
    c.requester_email.toLowerCase() === user.email.toLowerCase()
      ? personName(c.recipient_name, c.recipient_email, t("Friend from WhatsApp"))
      : personName(c.requester_name, c.requester_email, t("Friend from WhatsApp"));

  const friendEmail = (c) =>
    c.requester_email.toLowerCase() === user.email.toLowerCase() ? c.recipient_email : c.requester_email;

  return (
    <div className="min-h-screen bg-background">
      <nav className="md:hidden border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <HeaderDewey />
          <Link to="/dashboard">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t("Dashboard")}
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 lg:px-8 py-8 md:pt-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="md:col-span-2">
          <h1 className="font-fraunces text-3xl font-medium mb-1 flex items-center gap-2">
            <Users className="w-6 h-6 text-primary" /> {t("Friends")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t("Share your shelf publicly or connect with friends to lend books to each other.")}
          </p>
        </div>

        <FriendRequests className="md:col-span-2" onAnswered={reload} />

        {/* Ways to invite: WhatsApp first, the shelf link and email beside it */}
        <div className="md:col-span-2 bg-card border border-border rounded-2xl grid grid-cols-1 md:grid-cols-2">
          <div className="p-5">
            <WhatsAppInvite />
          </div>

          <div className="border-t md:border-t-0 md:border-s border-border divide-y divide-border">
            <div className="p-5">
              <p className="text-sm font-medium mb-2">{t("Add a friend")}</p>
              <div role="group" aria-label={t("How to reach them")} className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 mb-3">
                {[["phone", t("Phone number")], ["email", t("Email")]].map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={by === key} onClick={() => setBy(key)}
                    className={`rounded-lg min-h-[40px] text-sm font-medium transition-colors ${by === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
                    {label}
                  </button>
                ))}
              </div>
              {by === "phone" ? <AddByPhone /> : (
                <>
                  <p className="text-xs text-muted-foreground mb-3">
                    {t("They'll get an email. Once they accept, you'll see each other's books.")}
                  </p>
                  <div className="flex gap-2">
                    <Input
                      type="email"
                      placeholder="friend@example.com"
                      value={inviteEmail}
                      onChange={(e) => { setInviteEmail(e.target.value); setSentMsg(""); setNotJoined(null); }}
                      onKeyDown={(e) => e.key === "Enter" && sendRequest()}
                      className="flex-1"
                    />
                    <Button onClick={() => sendRequest()} variant="outline" disabled={sending || !inviteEmail.trim()} className="gap-1.5 shrink-0">
                      {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                      {t("Add")}
                    </Button>
                  </div>
                  {sentMsg && <p className="text-xs mt-2 text-muted-foreground">{sentMsg}</p>}
                  {notJoined && (
                    <div className="flex items-center justify-between gap-3 mt-3">
                      <p className="text-sm min-w-0 break-words">
                        {notJoined.invited ? t("Invitation sent to {email}.", { email: inviteEmail.trim() })
                          : notJoined.failed ? t("We couldn't email them. Send them your link instead.")
                            : t("{email} hasn't joined Shelf yet.", { email: inviteEmail.trim() })}
                      </p>
                      {!notJoined.invited && !notJoined.failed && (
                        <Button size="sm" onClick={() => sendRequest({ invite: true })} className="shrink-0">{t("Send invite")}</Button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-5">
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <p className="text-sm font-medium">{t("Share your shelf")}</p>
                {user?.username && (
                  <a href={shelfUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 shrink-0">
                    {t("View public profile")} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                {t("Anyone with this link can view your public shelf and request to borrow books.")}
              </p>
              {user?.username ? (
                <div className="flex gap-2">
                  <Input value={shelfUrl} readOnly dir="ltr" className="flex-1 text-muted-foreground" />
                  <Button onClick={handleCopyLink} variant="outline" className="gap-1.5 shrink-0">
                    {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                    {copied ? t("Copied") : t("Copy")}
                  </Button>
                </div>
              ) : (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700">
                    {rich("Set a username on your <0>profile</0> to get a shareable link to your public shelf.", {}, [<Link to="/profile" className="font-medium underline" />])}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="md:col-span-2 empty:hidden">
          <SuggestedUsers onAdded={reload} />
        </div>

        {loading ? (
          <div className="md:col-span-2 flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {/* Friends */}
            <Section title={t("Your Friends ({count})", { count: friends.length })}>
              {friends.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center md:col-span-2">{t("No friends yet. Send an invite above!")}</p>
              ) : friends.map((c) => (
                <Row key={c.id}
                  name={friendName(c)}
                  email={friendEmail(c)}
                  badge={c.not_joined
                    ? <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{t("Not on Shelf yet")}</span>
                    : <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">{t("Connected")}</span>}
                  actions={
                    <Button size="sm" variant="ghost" onClick={() => remove(c)} className="h-8 text-muted-foreground hover:text-destructive">
                      {t("Remove")}
                    </Button>
                  }
                />
              ))}
            </Section>

            {asked.length > 0 && (
              <Section title={t("Waiting for an answer")}>
                {asked.map((c) => (
                  <Row key={c.id}
                    name={friendName(c)}
                    email={c.recipient_name ? friendEmail(c) : ""}
                    actions={
                      <Button size="sm" variant="ghost" onClick={() => cancel(c)} className="h-8 text-muted-foreground hover:text-destructive">
                        {t("Cancel")}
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
    <div className="md:col-span-2">
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">{title}</h2>
      <div className="bg-card border border-border rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2 [&>*]:border-b [&>*]:border-border [&>*]:-mb-px">
        {children}
      </div>
    </div>
  );
}

function Row({ name, email, badge, actions }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-sm font-medium text-primary shrink-0">
        {(name || email || "?").charAt(0).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{name}</p>
        {shownEmail(email) && <p className="text-xs text-muted-foreground truncate">{email}</p>}
      </div>
      {badge}
      {actions}
    </div>
  );
}