import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Loader2, Mail, Clock } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import GroupShell from "@/components/groups/GroupShell";
import GroupCard from "@/components/groups/GroupCard";
import FindGroups from "@/components/groups/FindGroups";
import CreateGroupModal from "@/components/groups/CreateGroupModal";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { t } from "@/i18n";

export default function Groups() {
  const navigate = useNavigate();
  const [data, setData] = useRemembered("groups", { groups: [], invitations: [], requests: [] });
  const [loading, setLoading] = useState(!isRemembered("groups"));
  const [error, setError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = async () => {
    try {
      const res = await api.functions.invoke("getMyGroups", {});
      setData(res.data || { groups: [], invitations: [], requests: [] });
      setError(null);
      setLoading(false);
    } catch (e) {
      // Keep the spinner while the login page opens.
      if (await api.auth.redirectIfSignedOut(e)) return;
      setError(e?.response?.data?.error || e?.message || t("Could not load your groups."));
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const { groups, invitations, requests } = data;

  return (
    <GroupShell>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-1">{t("Lending groups")}</h1>
          <p className="text-muted-foreground text-sm max-w-lg">
            {t("Private communities you lend within. Books shared with a group are visible to its members.")}
          </p>
        </div>
        <Button className="gap-1.5 shrink-0" onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4" /> {t("Create a group")}
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-8">
          {error && (
            <div className="text-center px-4 py-10 border border-dashed border-border rounded-2xl">
              <h2 className="font-fraunces text-xl font-medium mb-1">{t("Could not load your groups.")}</h2>
              <p className="text-muted-foreground text-sm mb-6">{error}</p>
              <Button variant="outline" onClick={() => { setLoading(true); load(); }}>{t("Try again")}</Button>
            </div>
          )}

          {invitations.length > 0 && (
            <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h2 className="text-sm font-medium inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-primary" /> {t("Invitations for you")}
              </h2>
              <ul className="space-y-1.5">
                {invitations.map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      {inv.group_name}
                      {inv.invited_by_name ? (
                        <span className="text-muted-foreground"> {t("— invited by {invitedByName}", { invitedByName: inv.invited_by_name })}</span>
                      ) : null}
                    </span>
                    <Link to={`/group-invite/${inv.token}`} className="shrink-0">
                      <Button size="sm" variant="outline">
                        {t("Review")}
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {requests.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <h2 className="text-sm font-medium inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-muted-foreground" /> {t("Waiting for approval")}
              </h2>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {requests.map((r) => (
                  <li key={r.id} className="truncate">
                    {r.group_name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {error ? null : groups.length === 0 ? (
            <div className="text-center px-4 py-10 border border-dashed border-border rounded-2xl">
              <div className="text-5xl mb-4">🤝</div>
              <h2 className="font-fraunces text-xl font-medium mb-1">{t("No groups yet")}</h2>
              <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
                {t("Start a group for your synagogue, building, or book club, and share books with people who know you.")}
              </p>
              <Button className="gap-1.5" onClick={() => setShowCreate(true)}>
                <Plus className="w-4 h-4" /> {t("Create your first group")}
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {groups.map((group) => (
                <GroupCard key={group.id} group={group} />
              ))}
            </div>
          )}

          <FindGroups onAsked={load} />
        </div>
      )}

      {showCreate && (
        <CreateGroupModal
          onCreated={(group) => {
            setShowCreate(false);
            if (group?.id) navigate(`/groups/${group.id}`);
            else load();
          }}
          onClose={() => setShowCreate(false)}
        />
      )}
    </GroupShell>
  );
}