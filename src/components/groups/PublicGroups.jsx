import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Loader2, MapPin, Users } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import GroupPhoto from "@/components/groups/GroupPhoto";
import { useRemembered } from "@/lib/remembered";
import { t, tn } from "@/i18n";

// The groups anyone can find and join (functions/shared/publicGroups.ts), nearest first.
export default function PublicGroups() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [groups, setGroups] = useRemembered("public-groups", []);
  const [joining, setJoining] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.functions.invoke("publicGroups", {})
      .then(({ data }) => setGroups(data.groups))
      .catch((e) => console.error("Failed to load the public groups", e));
  }, [setGroups]);

  const join = async (group) => {
    const ok = await confirm({
      title: t("Join {name}?", { name: group.name }),
      description: t("The members will see your name and the books you lend, and you'll see theirs. You can leave at any time."),
      confirmText: t("Join group"),
    });
    if (!ok) return;
    setJoining(group.id);
    setError(null);
    try {
      await api.functions.invoke("publicGroups", { action: "join", group_id: group.id });
      navigate(`/groups/${group.id}`);
    } catch (e) {
      setError(e?.response?.data?.error || t("Could not join the group."));
      setJoining(null);
    }
  };

  const shown = groups.filter((g) => !g.joined);
  if (!shown.length) return null;
  return (
    <section>
      <h2 className="font-fraunces text-xl font-medium">{t("Public groups")}</h2>
      <p className="text-muted-foreground text-sm mb-4">{t("Open to anyone who lives nearby.")}</p>
      {error && <p role="alert" className="text-sm text-destructive mb-3">{error}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((group) => (
          <li key={group.id} className="flex flex-col bg-card border border-border rounded-2xl p-5">
            <div className="flex items-start gap-3">
              <GroupPhoto url={group.photo_url} className="w-12 h-12 rounded-xl" />
              <div className="min-w-0 flex-1">
                <h3 className="font-fraunces text-lg font-medium truncate">{group.name}</h3>
                {group.description && <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{group.description}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-4 mb-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" />{group.city}</span>
              <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{tn(group.members, "{count} member", "{count} members")}</span>
              <span className="inline-flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" />{tn(group.books, "{count} book", "{count} books")}</span>
            </div>
            <Button variant="outline" className="mt-auto" disabled={!!joining} onClick={() => join(group)}>
              {joining === group.id && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
              {t("Join group")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
