import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { api } from "@/api/client";
import { SettingRow } from "@/components/profile/SettingRow";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

// Profile setting: current plan and the groups they run. Hidden when billing is off.
export default function PlanRow() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    api.functions.invoke("getMyPlan", {}).then((r) => setInfo(r.data)).catch(() => {});
  }, []);
  if (!info?.billing || !info.signed_in) return null;
  const plus = info.plan === "plus";
  return (
    <SettingRow
      title={plus ? <span className="inline-flex items-center gap-1.5">Shelf Plus <Sparkles className="w-4 h-4 text-primary" /></span> : t("Free plan")}
      note={plus
        ? t("Run as many lending groups as you like. Thanks for keeping Shelf running.")
        : t("Groups you run: {groups} of {groupLimit}.", { groups: info.usage?.groups ?? 0, groupLimit: info.free_limits.groups })}
    >
      <Button asChild variant="outline" size="sm">
        <Link to="/plan">{plus ? t("Manage plan") : t("See Shelf Plus")}</Link>
      </Button>
    </SettingRow>
  );
}
