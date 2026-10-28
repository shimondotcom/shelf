import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Loader2, Users, Check, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import GroupShell from "@/components/groups/GroupShell";

// Landing page for a group join link or an invitation email. Nothing here grants
// access by itself — an invitation must be accepted, and a join link only files a
// request that an admin approves.
export default function GroupInvite() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [actionError, setActionError] = useState(null);

  const call = async (action, extra = {}) => {
    const res = await base44.functions.invoke("joinLendingGroup", { action, token, ...extra });
    return res.data;
  };

  useEffect(() => {
    (async () => {
      const user = await base44.auth.me().catch(() => null);
      if (!user) {
        base44.auth.redirectToLogin(window.location.href);
        return;
      }
      try {
        const data = await call("resolve");
        setState({ loading: false, data, error: null });
      } catch (e) {
        setState({
          loading: false,
          data: null,
          error: e?.response?.data?.error || e?.message || "This link is no longer valid.",
        });
      }
    })();
  }, [token]);

  const run = async (action, extra) => {
    setBusy(true);
    setActionError(null);
    try {
      const data = await call(action, extra);
      setOutcome(data?.status || action);
    } catch (e) {
      setActionError(e?.response?.data?.error || e?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const shell = (children) => (
    <GroupShell backTo="/groups" backLabel="My groups">
      {children}
    </GroupShell>
  );

  if (state.loading) {
    return shell(
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>,
    );
  }

  if (state.error) {
    return shell(
      <div className="max-w-md mx-auto text-center py-16">
        <div className="text-4xl mb-3">🔗</div>
        <h1 className="font-fraunces text-xl font-medium mb-2">This link is no longer valid</h1>
        <p className="text-sm text-muted-foreground mb-6">{state.error}</p>
        <Link to="/groups">
          <Button variant="outline">Go to my groups</Button>
        </Link>
      </div>,
    );
  }

  const { group, kind, isMember, role, requestPending, invitation, linkActive } = state.data;

  if (isMember) {
    return shell(
      <div className="max-w-md mx-auto text-center py-16">
        <div className="text-4xl mb-3">✅</div>
        <h1 className="font-fraunces text-xl font-medium mb-2">You are in {group.name}</h1>
        <p className="text-sm text-muted-foreground mb-6">
          {role === "admin" ? "You are an admin of this group." : "You can browse the books shared with this group."}
        </p>
        <Link to={`/groups/${group.id}`}>
          <Button>Open group</Button>
        </Link>
      </div>,
    );
  }

  if (outcome === "member" || outcome === "pending") {
    return shell(
      <div className="max-w-md mx-auto text-center py-16">
        <div className="text-4xl mb-3">{outcome === "member" ? "✅" : "⏳"}</div>
        <h1 className="font-fraunces text-xl font-medium mb-2">
          {outcome === "member" ? `You joined ${group.name}` : "Request sent"}
        </h1>
        <p className="text-sm text-muted-foreground mb-6">
          {outcome === "member"
            ? "The group's shared books are now on your dashboard."
            : "An admin will review your request. You will see the group in your list once you are approved."}
        </p>
        <Link to={outcome === "member" ? `/groups/${group.id}` : "/groups"}>
          <Button>{outcome === "member" ? "Open group" : "Go to my groups"}</Button>
        </Link>
      </div>,
    );
  }

  const declined = outcome === "declined";
  const canAcceptInvite = kind === "invite" && invitation?.status === "pending";

  return shell(
    <div className="max-w-md mx-auto py-10">
      <div className="bg-card border border-border rounded-2xl p-6">
        <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2 inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" /> Private lending group
        </p>
        <h1 className="font-fraunces text-2xl font-medium mb-2">{group.name}</h1>
        {group.description && <p className="text-sm text-muted-foreground mb-5">{group.description}</p>}

        {declined ? (
          <p className="text-sm text-muted-foreground">
            You declined this invitation. Ask an admin to invite you again if you change your mind.
          </p>
        ) : canAcceptInvite ? (
          <>
            <p className="text-sm text-muted-foreground mb-4">
              You were invited to join. Accepting lets you borrow from and share with this group.
            </p>
            {actionError && <p className="text-sm text-destructive mb-3">{actionError}</p>}
            <div className="flex flex-col sm:flex-row gap-2">
              <Button className="gap-1.5 flex-1" disabled={busy} onClick={() => run("accept_invite")}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Accept invitation
              </Button>
              <Button variant="ghost" className="gap-1.5" disabled={busy} onClick={() => run("decline_invite")}>
                <X className="w-4 h-4" /> Decline
              </Button>
            </div>
          </>
        ) : requestPending ? (
          <p className="text-sm text-muted-foreground">
            Your request is waiting for an admin to approve it. You will see the group in your list once you are in.
          </p>
        ) : !linkActive ? (
          <p className="text-sm text-muted-foreground">
            This group is not accepting new members right now. Ask one of its admins for an invitation.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-3">
              Ask to join. An admin of this group approves every request.
            </p>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Say hello, or share how you know the group (optional)"
              rows={3}
              className="mb-3"
            />
            {actionError && <p className="text-sm text-destructive mb-3">{actionError}</p>}
            <Button className="w-full" disabled={busy} onClick={() => run("request", { message })}>
              {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Request to join
            </Button>
          </>
        )}
      </div>
    </div>,
  );
}