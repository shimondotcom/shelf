import { useEffect, useState } from "react";
import { BookOpen, Clock, Loader2, MapPin, Users } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import GroupPhoto from "@/components/groups/GroupPhoto";
import { useRemembered } from "@/lib/remembered";
import { t, tn } from "@/i18n";

// The groups people can find and ask to join (functions/shared/findGroups.ts), nearest first.
export default function FindGroups({ onAsked }) {
  const [groups, setGroups] = useRemembered("find-groups", []);
  const [asking, setAsking] = useState(null); // the group

  useEffect(() => {
    api.functions.invoke("findGroups", {})
      .then(({ data }) => setGroups(data.groups))
      .catch((e) => console.error("Failed to load the groups to find", e));
  }, [setGroups]);

  if (!groups.length) return null;
  return (
    <section>
      <h2 className="font-fraunces text-xl font-medium">{t("Groups you can ask to join")}</h2>
      <p className="text-muted-foreground text-sm mb-4">{t("An admin says yes or no to each person.")}</p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <li key={group.id} className="flex flex-col bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <GroupPhoto url={group.photo_url} className="w-12 h-12 rounded-xl" />
              <h3 className="font-fraunces text-lg font-medium truncate min-w-0 flex-1">{group.name}</h3>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-4 mb-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{group.city}</span>
              <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{tn(group.members, "{count} member", "{count} members")}</span>
              <span className="inline-flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" />{tn(group.books, "{count} book", "{count} books")}</span>
            </div>
            {group.asked ? (
              <p className="mt-auto h-9 text-sm text-muted-foreground inline-flex items-center gap-1.5"><Clock className="w-4 h-4" /> {t("Request sent")}</p>
            ) : (
              <Button variant="outline" className="mt-auto" onClick={() => setAsking(group)}>{t("Ask to join")}</Button>
            )}
          </li>
        ))}
      </ul>
      {asking && (
        <AskToJoin
          group={asking}
          onClose={() => setAsking(null)}
          onSent={() => {
            setGroups(groups.map((g) => (g.id === asking.id ? { ...g, asked: true } : g)));
            setAsking(null);
            onAsked?.();
          }}
        />
      )}
    </section>
  );
}

function AskToJoin({ group, onClose, onSent }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await api.functions.invoke("findGroups", { action: "ask", group_id: group.id, message });
      onSent();
    } catch (e2) {
      setError(e2?.response?.data?.error || t("Something went wrong. Please try again."));
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-fraunces">{t("Ask to join {name}", { name: group.name })}</DialogTitle>
          <DialogDescription>
            {t("The admins see your name, your email address and what you write. If they say yes, you and the members see each other's names and books.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={send} className="space-y-4">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            aria-label={t("A line about you")}
            placeholder={t("A line about you, like where you live or who you know in the group")}
            maxLength={300}
            rows={3}
            autoFocus
          />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={sending}>{t("Cancel")}</Button>
            <Button type="submit" disabled={sending || !message.trim()}>
              {sending && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
              {t("Ask to join")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
