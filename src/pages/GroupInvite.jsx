import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Loader2, Users, Check, X } from "lucide-react";
import { api } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import GroupShell from "@/components/groups/GroupShell";
import GroupPhoto from "@/components/groups/GroupPhoto";
import { t, tn } from "@/i18n";

// Landing page for a group join link or an invitation email. Nothing here grants
// access by itself — an invitation must be accepted, and a join link only files a
// request that an admin approves.
export default function GroupInvite() {
  const confirm = useConfirm();
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [goal, setGoal] = useState(null); // after joining a group that isn't open yet
  const [actionError, setActionError] = useState(null);

  const call = async (action, extra = {}) => {
    const res = await api.functions.invoke("joinLendingGroup", { action, token, ...extra });
    return res.data;
  };

  useEffect(() => {
    (async () => {
      const user = await api.auth.me().catch(() => null);
      if (!user) {
        api.auth.redirectToLogin(window.location.href);
        return;
      }
      try {
        const data = await call("resolve");
        setState({ loading: false, data, error: null });
      } catch (e) {
        setState({
          loading: false,
          data: null,
          error: e?.response?.data?.error || e?.message || t("This link is no longer valid."),
        });
      }
    })();
  }, [token]);

  const decline = async () => {
    if (await confirm({ title: t("Decline this invitation?"), confirmText: t("Decline") })) run("decline_invite");
  };

  const run = async (action, extra) => {
    setBusy(true);
    setActionError(null);
    try {
      const data = await call(action, extra);
      setGoal(data?.goal || null);
      setOutcome(data?.status || action);
    } catch (e) {
      setActionError(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const shell = (children) => (
    <GroupShell backTo="/groups" backLabel={t("My groups")}>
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
        <h1 className="font-fraunces text-xl font-medium mb-2">{t("This link is no longer valid")}</h1>
        <p className="text-sm text-muted-foreground mb-6">{state.error}</p>
        <Link to="/groups">
          <Button variant="outline">{t("Go to my groups")}</Button>
        </Link>
      </div>,
    );
  }

  const { group, kind, isMember, role, requestPending, invitation, linkActive } = state.data;

  const notOpen = ({ joined, goal: all, left }) => `${t("{joined} of {goal} friends are in", { joined, goal: all })}. ${tn(left, "{count} more and your library opens.", "{count} more and your library opens.")}`;

  if (isMember) {
    return shell(
      <div className="max-w-md mx-auto text-center py-16">
        <div className="text-4xl mb-3">✅</div>
        <h1 className="font-fraunces text-xl font-medium mb-2">{t("You are in {name}", { name: group.name })}</h1>
        <p className="text-sm text-muted-foreground mb-6">
          {role === "admin" ? t("You are an admin of this group.") : state.data.goal ? notOpen(state.data.goal) : t("You can browse the books shared with this group.")}
        </p>
        <Link to={`/groups/${group.id}`}>
          <Button>{t("Open group")}</Button>
        </Link>
      </div>,
    );
  }

  if (outcome === "member" || outcome === "pending") {
    return shell(
      <div className="max-w-md mx-auto text-center py-16">
        <div className="text-4xl mb-3">{outcome === "member" ? "✅" : "⏳"}</div>
        <h1 className="font-fraunces text-xl font-medium mb-2">
          {outcome === "member" ? t("You joined {name}", { name: group.name }) : t("Request sent")}
        </h1>
        <p className="text-sm text-muted-foreground mb-6">
          {outcome === "member"
            ? goal ? notOpen(goal) : t("The group's shared books are now on your dashboard.")
            : t("An admin will review your request. You will see the group in your list once you are approved.")}
        </p>
        <Link to={outcome === "member" ? `/groups/${group.id}` : "/groups"}>
          <Button>{outcome === "member" ? t("Open group") : t("Go to my groups")}</Button>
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
          <Users className="w-3.5 h-3.5" /> {t("Private lending group")}
        </p>
        <div className="flex items-center gap-3 mb-2">
          {group.photo_url && <GroupPhoto url={group.photo_url} className="w-14 h-14 rounded-xl" />}
          <h1 className="font-fraunces text-2xl font-medium min-w-0 break-words">{group.name}</h1>
        </div>
        {group.description && <p className="text-sm text-muted-foreground mb-5">{group.description}</p>}

        {declined ? (
          <p className="text-sm text-muted-foreground">
            {t("You declined this invitation. Ask an admin to invite you again if you change your mind.")}
          </p>
        ) : canAcceptInvite ? (
          <>
            <p className="text-sm text-muted-foreground mb-4">
              {t("You were invited to join. Accepting lets you borrow from and share with this group.")}
            </p>
            {actionError && <p className="text-sm text-destructive mb-3">{actionError}</p>}
            <div className="flex flex-col sm:flex-row gap-2">
              <Button className="gap-1.5 flex-1" disabled={busy} onClick={() => run("accept_invite")}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {t("Accept invitation")}
              </Button>
              <Button variant="ghost" className="gap-1.5" disabled={busy} onClick={decline}>
                <X className="w-4 h-4" /> {t("Decline")}
              </Button>
            </div>
          </>
        ) : requestPending ? (
          <p className="text-sm text-muted-foreground">
            {t("Your request is waiting for an admin to approve it. You will see the group in your list once you are in.")}
          </p>
        ) : !linkActive ? (
          <p className="text-sm text-muted-foreground">
            {t("This group is not accepting new members right now. Ask one of its admins for an invitation.")}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-3">
              {t("Ask to join. An admin of this group approves every request.")}
            </p>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("Say hello, or share how you know the group (optional)")}
              rows={3}
              className="mb-3"
            />
            {actionError && <p className="text-sm text-destructive mb-3">{actionError}</p>}
            <Button className="w-full" disabled={busy} onClick={() => run("request", { message })}>
              {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
              {t("Request to join")}
            </Button>
          </>
        )}
      </div>
    </div>,
  );
}