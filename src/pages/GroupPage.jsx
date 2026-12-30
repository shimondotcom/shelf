import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { api } from "@/api/client";
import GroupShell from "@/components/groups/GroupShell";
import GroupMembers from "@/components/groups/GroupMembers";
import GroupJoinRequests from "@/components/groups/GroupJoinRequests";
import GroupBooks from "@/components/groups/GroupBooks";
import GroupReading from "@/components/groups/GroupReading";
import GroupGoal from "@/components/groups/GroupGoal";
import GroupHeader from "@/components/groups/GroupHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { shownEmail } from "@/lib/personName";
import { useRemembered } from "@/lib/remembered";
import { isRtl, rich, t } from "@/i18n";

export default function GroupPage() {
  const { groupId } = useParams();
  const [detail, setDetail] = useRemembered(`group:${groupId}`, null);
  const [loading, setLoading] = useState(!detail);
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
      <GroupHeader group={group} isAdmin={isAdmin} onChanged={load} />

      {group.goal && <GroupGoal group={group} members={members} canInvite={isAdmin || group.members_share} />}

      {requests.length > 0 && (
        <section className="mb-6">
          <h2 className="text-sm font-medium mb-2">{t("Waiting to join")}</h2>
          <GroupJoinRequests requests={requests} onChanged={load} />
        </section>
      )}

      <Tabs defaultValue="books" dir={isRtl ? "rtl" : "ltr"}>
        <TabsList>
          <TabsTrigger value="books">{t("Books")} <Count>{books.length}</Count></TabsTrigger>
          <TabsTrigger value="members">{t("Members")} <Count>{members.length}</Count></TabsTrigger>
          <TabsTrigger value="reading">{t("Reading")}</TabsTrigger>
        </TabsList>

        <TabsContent value="books" className="mt-4">
          <GroupBooks books={books} groupId={group.id} closed={!!group.goal} onBorrowed={load} />
          <p className="text-xs text-muted-foreground mt-6">
            {rich("Members' books show up here on their own. <0>Choose if yours do</0>", {}, [<Link to="/profile" className="text-primary underline underline-offset-4" />])}
          </p>
        </TabsContent>

        <TabsContent value="reading" className="mt-4 max-w-2xl">
          <GroupReading groupId={group.id} />
        </TabsContent>

        <TabsContent value="members" className="mt-4 max-w-2xl space-y-6">
          <GroupMembers members={members} isAdmin={isAdmin} onChanged={load} />
          {invitations.length > 0 && (
            <section>
              <h2 className="text-sm font-medium mb-1.5">{t("Invited, not joined yet")}</h2>
              <ul className="text-sm text-muted-foreground space-y-1">
                {invitations.map((i) => (
                  <li key={i.id} className="truncate">
                    {[i.invited_name, shownEmail(i.invited_email)].filter(Boolean).join(" — ") || t("Someone from WhatsApp")}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </TabsContent>
      </Tabs>
    </GroupShell>
  );
}

const Count = ({ children }) => <span className="ms-1.5 text-xs font-normal text-muted-foreground">{children}</span>;
