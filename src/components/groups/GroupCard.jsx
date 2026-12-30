import { Link } from "react-router-dom";
import { Users, BookOpen, Lock, ShieldCheck, Clock } from "lucide-react";
import GroupPhoto from "@/components/groups/GroupPhoto";
import { t, tn } from "@/i18n";

// Every group is private, and looks it (Shimon, December 2026): shaded, with a lock.
export default function GroupCard({ group }) {
  return (
    <Link
      to={`/groups/${group.id}`}
      className="block bg-primary/5 border border-primary/20 rounded-2xl p-5 hover:shadow-md transition-shadow"
    >
      <div className="flex items-start gap-3">
        <GroupPhoto url={group.photo_url} className="w-12 h-12 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h3 className="font-fraunces text-lg font-medium truncate">{group.name}</h3>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary"><Lock className="w-3 h-3" /> {t("Private")}</p>
          {group.description && (
            <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{group.description}</p>
          )}
        </div>
        {group.role === "admin" && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="w-3 h-3" /> {t("Admin")}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          {tn(group.memberCount, "{count} member", "{count} members")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5" />
          <span>
            {tn(group.bookCount, "{count} book", "{count} books")}
            {group.myBookCount > 0 && <> · {t("{count} yours", { count: group.myBookCount })}</>}
          </span>
        </span>
        {group.goal && (
          <span className="text-primary font-medium">
            {t("{joined} of {goal} friends are in", { joined: group.goal.joined, goal: group.goal.goal })}
          </span>
        )}
        {group.pendingRequestCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-primary font-medium">
            <Clock className="w-3.5 h-3.5" />
            {t("{pendingRequestCount} waiting", { pendingRequestCount: group.pendingRequestCount })}
          </span>
        )}
      </div>
    </Link>
  );
}