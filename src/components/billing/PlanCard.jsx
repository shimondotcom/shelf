import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

// Profile card: current plan and this month's photo scans. Hidden when billing is off.
export default function PlanCard() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    base44.functions.invoke("getMyPlan", {}).then((r) => setInfo(r.data)).catch(() => {});
  }, []);
  if (!info?.billing || !info.signed_in) return null;
  const plus = info.plan === "plus";
  return (
    <div className="mt-8 bg-card border border-border rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h2 className="font-fraunces text-lg font-medium mb-1 inline-flex items-center gap-1.5">
          {plus ? <>Shelf Plus <Sparkles className="w-4 h-4 text-primary" /></> : "Free plan"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {plus
            ? "Unlimited photo scans and groups. Thanks for keeping Shelf running."
            : `${info.usage?.photo_scans ?? 0} of ${info.free_limits.photo_scans} photo scans used this month.`}
        </p>
      </div>
      <Button asChild variant={plus ? "outline" : "default"} className="shrink-0">
        <Link to="/plan">{plus ? "Manage plan" : "See Shelf Plus"}</Link>
      </Button>
    </div>
  );
}
