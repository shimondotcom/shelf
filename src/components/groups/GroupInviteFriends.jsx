import { useEffect, useState } from "react";
import { Check, Loader2, Users } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRemembered } from "@/lib/remembered";
import { t } from "@/i18n";

const SEARCH_FROM = 7; // friends, before a search box is worth its space

// The admin's own friends who are on Shelf and not in the group yet. They're added at once,
// except people who were in it before, who are asked, and friends without an
// account, who get an email. Those, and friends who are in it already, show up in a search,
// or when the list is short.
export default function GroupInviteFriends({ groupId, onInvited }) {
  const [friends, setFriends] = useRemembered(`group-friends:${groupId}`, null);
  const [query, setQuery] = useState("");
  const [sending, setSending] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.functions.invoke("getFriendsToInvite", { group_id: groupId })
      .then((res) => setFriends([...res.data.friends, ...(res.data.not_joined || []), ...(res.data.in_group || [])]))
      .catch((e) => {
        console.error("Failed to load friends to invite", e);
        setFriends((shown) => shown || []); // the other ways to invite still work
      });
  }, [groupId]);

  const nameOf = (friend) => friend.name || t("Friend from WhatsApp");

  const add = async (friend) => {
    setSending(friend.id);
    setNotice("");
    setError("");
    try {
      const { data } = await api.functions.invoke("inviteToGroup", { group_id: groupId, connection_id: friend.id });
      setFriends((all) => all.map((f) => (f.id === friend.id ? { ...f, [data.status]: true } : f)));
      if (!data.reached) setNotice(data.status === "added"
        ? t("{name} is in the group, but we couldn't message them, so let them know.", { name: nameOf(friend) })
        : t("The invitation for {name} is waiting on Shelf, but we couldn't message them, so let them know.", { name: nameOf(friend) }));
      onInvited?.();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t("Could not add them. Try again."));
    } finally {
      setSending(null);
    }
  };

  if (!friends) return <div className="h-28 rounded-xl bg-muted animate-pulse" />;
  if (!friends.length) return null;

  const wanted = query.trim().toLowerCase();
  const long = friends.length >= SEARCH_FROM;
  const shown = friends.filter((f) =>
    [nameOf(f), f.email || ""].some((x) => x.toLowerCase().includes(wanted)) && (wanted || !long || !(f.not_joined || f.in_group)));

  return (
    <div>
      <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
        <Users className="w-4 h-4 text-primary" /> {t("Your friends on Shelf")}
      </p>
      <p className="text-xs text-muted-foreground mb-3">{t("They're in the group right away. We tell them, and they can leave at any time.")}</p>
      {long && (
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search by name")} aria-label={t("Search by name")} className="mb-2" />
      )}
      {shown.length > 0 ? (
        <ul className="divide-y divide-border border border-border rounded-xl max-h-60 overflow-y-auto">
          {shown.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2">
              {f.photo_url ? (
                <img src={f.photo_url} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
              ) : (
                <span aria-hidden="true" className="w-8 h-8 rounded-full bg-primary/10 text-primary text-sm font-medium flex items-center justify-center shrink-0">
                  {[...nameOf(f)][0].toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p dir="auto" className="text-sm font-medium truncate text-start">{nameOf(f)}</p>
                {f.not_joined && !f.invited && (
                  <p className="text-xs text-muted-foreground">{t("Hasn't joined Shelf yet, so we'll email an invitation")}</p>
                )}
                {f.was_member && !f.invited && !f.added && (
                  <p className="text-xs text-muted-foreground">{t("Was in the group before, so we ask first")}</p>
                )}
              </div>
              {f.in_group ? (
                <span className="shrink-0 text-xs text-muted-foreground">{t("Already in the group")}</span>
              ) : f.invited || f.added ? (
                <span className="shrink-0 h-8 px-3 inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Check className="w-3.5 h-3.5" /> {f.added ? t("Added") : t("Invited")}
                </span>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0 h-8 gap-1.5"
                  disabled={!!sending}
                  onClick={() => add(f)}
                  aria-label={f.was_member || f.not_joined ? t("Invite {name}", { name: nameOf(f) }) : t("Add {name}", { name: nameOf(f) })}
                >
                  {sending === f.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {f.was_member || f.not_joined ? t("Invite") : t("Add")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : wanted && (
        <p className="text-sm text-muted-foreground">
          {wanted.includes("@") ? t("None of your friends on Shelf has this email. You can invite them by email below.") : t("No friends with that name.")}
        </p>
      )}
      {notice && <p role="status" className="text-xs text-muted-foreground mt-2">{notice}</p>}
      {error && <p role="alert" className="text-xs text-destructive mt-2">{error}</p>}
    </div>
  );
}
