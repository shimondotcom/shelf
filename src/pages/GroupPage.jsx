import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Loader2, Users, ShieldCheck } from "lucide-react";
import { base44 } from "@/api/base44Client";
import GroupShell from "@/components/groups/GroupShell";
import GroupBooks from "@/components/groups/GroupBooks";
import GroupMembers from "@/components/groups/GroupMembers";
import GroupJoinRequests from "@/components/groups/GroupJoinRequests";
import GroupInvitePanel from "@/components/groups/GroupInvitePanel";

export default function GroupPage() {
  const { groupId } = useParams();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      const res = await base44.functions.invoke("getGroupDetail", { group_id: groupId });
      setDetail(res.data);
      setError(null);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Could not open this group.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [groupId]);

  if (loading) {
    return (
      <GroupShell backTo="/groups" backLabel="Groups">
        <div className="flex justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </GroupShell>
    );
  }

  if (error || !detail) {
    return (
      <GroupShell backTo="/groups" backLabel="Groups">
        <div className="text-center py-20">
          <h1 className="font-fraunces text-xl font-medium mb-2">This group is not available</h1>
          <p className="text-sm text-muted-foreground mb-6">{error || "It may have been removed."}</p>
          <Link to="/groups" className="text-sm text-primary underline underline-offset-4">
            Back to your groups
          </Link>
        </div>
      </GroupShell>
    );
  }

  const { group, myRole, members, requests, invitations, books } = detail;
  const isAdmin = myRole === "admin";

  return (
    <GroupShell backTo="/groups" backLabel="Groups">
      {/* Header */}
      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium">{group.name}</h1>
          {isAdmin && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="w-3 h-3" /> Admin
            </span>
          )}
        </div>
        {group.description && <p className="text-muted-foreground text-sm max-w-2xl mb-2">{group.description}</p>}
        <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          {members.length} {members.length === 1 ? "member" : "members"} · {books.length}{" "}
          {books.length === 1 ? "book" : "books"} shared
        </p>
      </header>

      {isAdmin && (requests.length > 0 || invitations.length > 0) && (
        <p className="text-xs text-primary mb-6">
          {requests.length > 0 && `${requests.length} ${requests.length === 1 ? "person is" : "people are"} waiting to join. `}
          {invitations.length > 0 && `${invitations.length} invitation${invitations.length === 1 ? "" : "s"} still pending.`}
        </p>
      )}

      <div className="space-y-10">
        {/* Shared books */}
        <section>
          <h2 className="font-fraunces text-xl font-medium mb-1">Shared books</h2>
          <p className="text-muted-foreground text-sm mb-4">
            Every member's shelf is shared with this group automatically, so you can request any available book
            without adding the owner as a friend.
          </p>
          <GroupBooks
            books={books}
            myEmail={members.find((m) => m.isMe)?.user_email}
            groupId={group.id}
            onBorrowed={load}
          />
          <p className="text-xs text-muted-foreground mt-3">
            Your own books are included.{" "}
            <Link to="/profile" className="text-primary underline underline-offset-4">
              Change sharing settings
            </Link>
          </p>
        </section>

        {/* Members */}
        <section>
          <h2 className="font-fraunces text-xl font-medium mb-1">Members</h2>
          <p className="text-muted-foreground text-sm mb-4">
            {isAdmin ? "Promote another admin before stepping back, so the group is never left without one." : "Admins manage who joins this group."}
          </p>
          <GroupMembers members={members} isAdmin={isAdmin} onChanged={load} />
        </section>

        {/* Admin area */}
        {isAdmin && (
          <>
            <section>
              <h2 className="font-fraunces text-xl font-medium mb-1">Waiting to join</h2>
              <p className="text-muted-foreground text-sm mb-4">People who used the join link or were invited.</p>
              <GroupJoinRequests requests={requests} onChanged={load} />
            </section>

            <section>
              <h2 className="font-fraunces text-xl font-medium mb-1">Invite people</h2>
              <p className="text-muted-foreground text-sm mb-4">Send an email invite, or share the group link.</p>
              <GroupInvitePanel group={group} invitations={invitations} onChanged={load} />
            </section>
          </>
        )}
      </div>
    </GroupShell>
  );
}