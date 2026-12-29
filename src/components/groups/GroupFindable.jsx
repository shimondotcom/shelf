import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

// For admins: whether people on Shelf can find the group and ask to join (shared/findGroups.ts).
export default function GroupFindable({ group, busy, onSave }) {
  const [city, setCity] = useState("");
  return (
    <div>
      <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
        <Search className="w-4 h-4 text-primary" /> {t("Who can find this group")}
      </p>
      <p className="text-xs text-muted-foreground mb-3">
        {group.city
          ? t("Anyone on Shelf can find this group around {city} and ask to join. An admin says yes or no to each person.", { city: group.city })
          : t("Only people with an invitation. If you let people find it, anyone on Shelf sees its name, photo and city and how many members and books it has, and can ask to join. You say yes or no to each person.")}
      </p>
      {group.city ? (
        <Button type="button" variant="outline" disabled={busy} onClick={() => onSave(null)}>{t("Hide this group")}</Button>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSave(city.trim()); }}>
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("Which city?")} aria-label={t("Which city?")} maxLength={100} className="min-w-0" />
          <Button type="submit" variant="outline" className="shrink-0" disabled={busy || !city.trim()}>{t("Let people find it")}</Button>
        </form>
      )}
    </div>
  );
}
