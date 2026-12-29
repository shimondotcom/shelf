import { useState } from "react";
import { Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

// For admins: a private group is found only by people with an invitation, a public one by anyone.
export default function GroupPublic({ group, busy, onSave }) {
  const [city, setCity] = useState("");
  return (
    <div>
      <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
        <Globe className="w-4 h-4 text-primary" /> {t("Who can find this group")}
      </p>
      <p className="text-xs text-muted-foreground mb-3">
        {!group.city
          ? t("It's private: only people with an invitation can join. If you make it public, anyone nearby can find it, join it and see the members' names and books. Current members are told first, and it opens 3 days later.")
          : group.city_open
            ? t("Public group: anyone around {city} can find it and join.", { city: group.city })
            : t("This group becomes public in the next 3 days. Then anyone around {city} can find it, join it and see the members' names and books.", { city: group.city })}
      </p>
      {group.city ? (
        <Button type="button" variant="outline" disabled={busy} onClick={() => onSave(null)}>{t("Make private")}</Button>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSave(city.trim()); }}>
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("Which city?")} aria-label={t("Which city?")} maxLength={100} className="min-w-0" />
          <Button type="submit" variant="outline" className="shrink-0" disabled={busy || !city.trim()}>{t("Make public")}</Button>
        </form>
      )}
    </div>
  );
}
