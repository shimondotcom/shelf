import { Link } from "react-router-dom";
import { Users, BookOpen, ShieldCheck, Clock } from "lucide-react";

export default function GroupCard({ group }) {
  return (
    <Link
      to={`/groups/${group.id}`}
      className="block bg-card border border-border rounded-2xl p-5 hover:shadow-md transition-shadow"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-fraunces text-lg font-medium truncate">{group.name}</h3>
          {group.description && (
            <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{group.description}</p>
          )}
        </div>
        {group.role === "admin" && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="w-3 h-3" /> Admin
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5" />
          {group.bookCount} {group.bookCount === 1 ? "book" : "books"}
        </span>
        {group.pendingRequestCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-primary font-medium">
            <Clock className="w-3.5 h-3.5" />
            {group.pendingRequestCount} waiting
          </span>
        )}
      </div>
    </Link>
  );
}