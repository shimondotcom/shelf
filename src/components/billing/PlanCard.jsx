import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

// Profile card: current plan and this month's photo scans. Hidden when billing is off.
export default function PlanCard() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    api.functions.invoke("getMyPlan", {}).then((r) => setInfo(r.data)).catch(() => {});
  }, []);
  if (!info?.billing || !info.signed_in) return null;
  const plus = info.plan === "plus";
  return (
    <div className="mt-8 bg-card border border-border rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h2 className="font-fraunces text-lg font-medium mb-1 inline-flex items-center gap-1.5">
          {plus ? <>Shelf Plus <Sparkles className="w-4 h-4 text-primary" /></> : t("Free plan")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {plus
            ? t("Unlimited photo scans and groups. Thanks for keeping Shelf running.")
            : t("{photoScans} of {limit} photo scans used this month.", { photoScans: info.usage?.photo_scans ?? 0, limit: info.free_limits.photo_scans })}
        </p>
      </div>
      <Button asChild variant={plus ? "outline" : "default"} className="shrink-0">
        <Link to="/plan">{plus ? t("Manage plan") : t("See Shelf Plus")}</Link>
      </Button>
    </div>
  );
}
