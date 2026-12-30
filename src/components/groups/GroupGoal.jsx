import { Check, UserPlus } from "lucide-react";
import WhatsAppInvite from "@/components/WhatsAppInvite";
import { cn } from "@/lib/utils";
import { t, tn } from "@/i18n";

// A new group opens when enough friends have joined (functions/shared/groupGoal.ts). On the
// group's page until then: how far it is, and the message that brings in the rest.
export default function GroupGoal({ group, members, canInvite }) {
  const { goal, joined, left } = group.goal;
  // Whoever started it isn't one of the friends. The rest in the order they joined.
  const friends = [...members].sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at))).slice(1);

  return (
    <section className="mb-6 rounded-2xl border border-primary/20 bg-primary/5 p-5 grid gap-5 lg:grid-cols-2 lg:gap-8 lg:items-center">
      <div>
        <h2 className="font-fraunces text-xl font-medium">{t("{joined} of {goal} friends are in", { joined, goal })}</h2>
        <div className="flex gap-2 my-4" aria-hidden="true">
          {Array.from({ length: goal }, (_, i) => (
            <span key={i} className={cn(
              "w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium",
              i < joined ? "bg-primary text-primary-foreground" : "border-2 border-dashed border-primary/30 text-primary/40",
            )}>
              {i < joined ? friends[i]?.user_name?.trim()[0]?.toUpperCase() || <Check className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </span>
          ))}
        </div>
        <p className="text-sm font-medium">{tn(left, "{count} more and your library opens.", "{count} more and your library opens.")}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {t("Then you can all borrow from each other. Until then, add your books so they're ready.")}
        </p>
      </div>
      {canInvite && group.join_link_active && <WhatsAppInvite groupId={group.id} bare />}
    </section>
  );
}
