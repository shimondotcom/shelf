import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, Loader2, Users } from "lucide-react";
import { api } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/lib/AuthContext";
import { getConnections, getSharing } from "@/lib/preload";
import { useRemembered } from "@/lib/remembered";
import { personName } from "@/lib/personName";
import { t } from "@/i18n";

const NOBODY = { partner: null, sent: null, received: [], twins: [] };

// Who this person shares their shelf with, and invitations waiting (functions/shelfPartner.ts).
// `act` returns an error to show, or nothing.
export function useSharing() {
  const { user, updateUser } = useAuth();
  const [sharing, setSharing] = useRemembered("shelf-sharing", NOBODY);
  const email = user?.email;

  useEffect(() => {
    if (!email) return;
    getSharing().then((data) => setSharing(data)).catch((e) => console.error("Failed to load who shares this shelf", e));
  }, [email, setSharing]);

  const act = useCallback(async (action, id) => {
    try {
      const { data } = await api.functions.invoke("shelfPartner", { action, id });
      setSharing(data);
      // The account knows the other one's address, which decides which books are on the shelf.
      if (["accepted", "stopped"].includes(data.result)) updateUser({ shelf_partner: (await api.auth.refreshMe()).shelf_partner });
    } catch (e) {
      return e?.message || t("Something went wrong. Please try again.");
    }
  }, [setSharing, updateUser]);

  return { sharing, act };
}

const whatIsShared = () => t("Friends and groups of either of you will see the books of both, with your names and area. Hidden books, the page you're on and your chats with Dewey stay private.");

// Someone wants to share one shelf with this person. Renders nothing without an invitation.
export function ShelfInvitation({ sharing, act }) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const answer = async (id, action) => {
    setBusy(id);
    setError((await act(action, id)) || "");
    setBusy("");
  };
  const decline = async (r) => {
    if (await confirm({ title: t("Decline this invitation?"), description: t("{name} won't be told.", { name: r.name }), confirmText: t("Decline") })) answer(r.id, "decline");
  };
  return sharing.received.map((r) => (
    <section key={r.id} className="mb-6 bg-card border border-primary/30 rounded-2xl p-4">
      <h2 className="font-fraunces text-base font-semibold flex items-center gap-2">
        <Users className="w-4 h-4 text-primary shrink-0" /> {t("Share one shelf with {name}?", { name: r.name })}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("You'd both see all your books, and either of you could add, lend and remove them.")} {whatIsShared()}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" disabled={busy === r.id} onClick={() => answer(r.id, "accept")}>{t("Share a shelf")}</Button>
        <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => decline(r)}>{t("No, thanks")}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </section>
  ));
}

// Asking someone, waiting for them, or, once shared, both people's copies and how to stop.
export function ShareShelfDialog({ sharing, act, onRemoveBook, onClose }) {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [friends, setFriends] = useState(null);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { partner, sent, twins } = sharing;

  useEffect(() => {
    if (partner || sent) return;
    const me = (user?.email || "").toLowerCase();
    getConnections().then(({ connections = [] }) => setFriends(connections
      .filter((c) => c.status === "accepted" && !c.not_joined)
      .map((c) => ((c.requester_email || "").toLowerCase() === me
        ? { id: c.id, name: personName(c.recipient_name, c.recipient_email) }
        : { id: c.id, name: personName(c.requester_name, c.requester_email) }))
      .sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setError(t("Something went wrong. Please try again.")));
  }, [partner, sent, user?.email]);

  const run = async (action, id) => {
    setBusy(true);
    const failed = await act(action, id);
    setError(failed || "");
    setBusy(false);
    return !failed;
  };
  const stop = async () => {
    const ok = await confirm({
      title: t("Stop sharing?"),
      description: t("Each of you keeps the books you added. {name} will be told.", { name: partner.name }),
      confirmText: t("Stop sharing"),
    });
    if (ok && await run("stop")) onClose();
  };
  const takeBack = async () => {
    if (await confirm({ title: t("Take back the invitation?"), confirmText: t("Take back the invitation") })) run("cancel");
  };
  const removeCopy = async (book) => {
    setBusy(true);
    if (await onRemoveBook(book)) await act("status");
    setBusy(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle className="font-fraunces text-xl">
            {partner ? t("You share this shelf with {name}", { name: partner.name }) : t("Share with someone at home")}
          </DialogTitle>
          <DialogDescription>
            {partner
              ? t("You both see all your books, and either of you can add, lend and remove them.")
              : t("Have one shelf together with someone you live with. You'd both see all your books, and either of you could add, lend and remove them.")}
          </DialogDescription>
        </DialogHeader>

        {!partner && <p className="text-sm text-muted-foreground">{whatIsShared()}</p>}

        {!partner && sent && (
          <div className="rounded-xl border border-border p-4">
            <p className="text-sm font-medium">{t("Waiting for {name} to answer", { name: sent.name })}</p>
            <Button variant="outline" size="sm" className="mt-3" disabled={busy} onClick={takeBack}>{t("Take back the invitation")}</Button>
          </div>
        )}

        {!partner && !sent && friends?.length === 0 && (
          <div className="rounded-xl border border-border p-4 text-sm">
            <p>{t("You can share a shelf with someone once the two of you are friends on Shelf.")}</p>
            <Button asChild variant="outline" size="sm" className="mt-3"><Link to="/friends">{t("Add a friend")}</Link></Button>
          </div>
        )}

        {!partner && !sent && friends === null && !error && <Loader2 className="mx-auto w-5 h-5 animate-spin text-muted-foreground" />}

        {!partner && !sent && friends?.length > 0 && (
          <>
            <ul role="radiogroup" aria-label={t("Choose a friend")} className="max-h-60 overflow-y-auto divide-y divide-border rounded-xl border border-border">
              {friends.map((f) => (
                <li key={f.id}>
                  <button type="button" role="radio" aria-checked={chosen === f.id} onClick={() => setChosen(f.id)} className={`flex w-full items-center gap-3 px-4 py-3 text-start text-sm focus:outline-none focus-visible:bg-secondary ${chosen === f.id ? "bg-accent font-medium" : "hover:bg-secondary"}`}>
                    <span className="flex-1 min-w-0 truncate"><bdi>{f.name}</bdi></span>
                    {chosen === f.id && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">{t("You can share a shelf with someone once the two of you are friends on Shelf.")} <Link to="/friends" className="text-primary underline">{t("Add a friend")}</Link></p>
            <Button disabled={!chosen || busy} onClick={() => run("invite", chosen)}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Send invitation")}</Button>
            <p className="text-xs text-muted-foreground">{t("Nothing is shared until they say yes. You can stop at any time, and each of you keeps the books you added.")}</p>
          </>
        )}

        {partner && twins.length > 0 && (
          <div>
            <h3 className="text-sm font-medium">{t("Books you both added")}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("If you only have one copy at home, remove yours.")}</p>
            <ul className="mt-2 max-h-60 overflow-y-auto divide-y divide-border rounded-xl border border-border">
              {twins.map((b) => (
                <li key={b.id} className="flex items-center gap-3 px-4 py-2">
                  <span className="flex-1 min-w-0 truncate text-sm"><bdi>{b.title}</bdi></span>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => removeCopy(b)}>{t("Remove mine")}</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {partner && <Button variant="outline" disabled={busy} onClick={stop}>{t("Stop sharing")}</Button>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

// The small line under "My shelf" once it's shared.
export function SharedWith({ name, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <Users className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{t("Shared with {name}", { name })}</span> <ChevronRight className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" />
    </button>
  );
}
