import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Loader2, Users, ShieldCheck } from "lucide-react";
import { api } from "@/api/client";
import GroupShell from "@/components/groups/GroupShell";
import GroupMembers from "@/components/groups/GroupMembers";
import GroupJoinRequests from "@/components/groups/GroupJoinRequests";
import GroupInvitePanel from "@/components/groups/GroupInvitePanel";
import { rich, t, tn } from "@/i18n";

export default function GroupPage() {
  const { groupId } = useParams();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      const res = await api.functions.invoke("getGroupDetail", { group_id: groupId });
      setDetail(res.data);
      setError(null);
      setLoading(false);
    } catch (e) {
      // Keep the spinner while the login page opens.
      if (await api.auth.redirectIfSignedOut(e)) return;
      setError(e?.response?.data?.error || e?.message || t("Could not open this group."));
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [groupId]);

  if (loading) {
    return (
      <GroupShell backTo="/groups" backLabel={t("Groups")}>
        <div className="flex justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </GroupShell>
    );
  }

  if (error || !detail) {
    return (
      <GroupShell backTo="/groups" backLabel={t("Groups")}>
        <div className="text-center py-20">
          <h1 className="font-fraunces text-xl font-medium mb-2">{t("This group is not available")}</h1>
          <p className="text-sm text-muted-foreground mb-6">{error || t("It may have been removed.")}</p>
          <Link to="/groups" className="text-sm text-primary underline underline-offset-4">
            {t("Back to your groups")}
          </Link>
        </div>
      </GroupShell>
    );
  }

  const { group, myRole, members, requests, invitations, books } = detail;
  const isAdmin = myRole === "admin";

  return (
    <GroupShell backTo="/groups" backLabel={t("Groups")}>
      {/* Header */}
      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium">{group.name}</h1>
          {isAdmin && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="w-3 h-3" /> {t("Admin")}
            </span>
          )}
        </div>
        {group.description && <p className="text-muted-foreground text-sm max-w-2xl mb-2">{group.description}</p>}
        <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          {tn(members.length, "{count} member", "{count} members")} · {tn(books.length, "{count} book shared", "{count} books shared")}
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          {rich("Member books are shared here automatically and appear in your dashboard under <0>Books shared with me</0>. <1>Sharing settings</1>", {}, [<Link to="/dashboard" className="text-primary underline underline-offset-4" />, <Link to="/profile" className="text-primary underline underline-offset-4" />])}
        </p>
      </header>

      {isAdmin && (requests.length > 0 || invitations.length > 0) && (
        <p className="text-xs text-primary mb-6">
          {requests.length > 0 && <>{tn(requests.length, "{count} person is waiting to join.", "{count} people are waiting to join.")} </>}
          {invitations.length > 0 && tn(invitations.length, "{count} invitation still pending.", "{count} invitations still pending.")}
        </p>
      )}

      <div className={isAdmin ? "grid grid-cols-1 xl:grid-cols-2 gap-10 items-start" : ""}>
        {/* Members */}
        <section>
          <h2 className="font-fraunces text-xl font-medium mb-1">{t("Members")}</h2>
          <p className="text-muted-foreground text-sm mb-4">
            {isAdmin ? t("Promote another admin before stepping back, so the group is never left without one.") : t("Admins manage who joins this group.")}
          </p>
          <GroupMembers members={members} isAdmin={isAdmin} onChanged={load} />
        </section>

        {/* Admin area */}
        {isAdmin && (
          <div className="space-y-10">
            <section>
              <h2 className="font-fraunces text-xl font-medium mb-1">{t("Waiting to join")}</h2>
              <p className="text-muted-foreground text-sm mb-4">{t("People who used the join link or were invited.")}</p>
              <GroupJoinRequests requests={requests} onChanged={load} />
            </section>

            <section>
              <h2 className="font-fraunces text-xl font-medium mb-1">{t("Invite people")}</h2>
              <p className="text-muted-foreground text-sm mb-4">{t("Send an email invite, or share the group link.")}</p>
              <GroupInvitePanel group={group} invitations={invitations} onChanged={load} />
            </section>
          </div>
        )}
      </div>
    </GroupShell>
  );
}