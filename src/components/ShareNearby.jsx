import { useEffect, useState } from "react";
import { MapPinned } from "lucide-react";
import NearMePrompt from "@/components/NearMePrompt";
import { SettingRow } from "@/components/profile/SettingRow";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { loadSharing, setSharing } from "@/lib/nearby";
import { useRemembered } from "@/lib/remembered";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

// Turning sharing with readers nearby on or off. Someone who hasn't said where they are is asked first.
function useSharing(onChanged) {
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const change = async (on) => {
    setSaving(true);
    setError("");
    try {
      const now = await setSharing(on);
      setAsking(!!now.needs_area);
      if (!now.needs_area) await onChanged(now);
    } catch (e) {
      console.error("Could not save sharing nearby", e);
      setError(t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };
  const prompt = asking && (
    <NearMePrompt note={t("The map circles the whole neighborhood or town, never your home. No street needed.")} onSaved={() => change(true)} />
  );
  return { saving, error, change, prompt };
}

// Asks once, on Browse and next to the map. `share` is null until they've answered.
export default function ShareNearby({ share, onChanged, className }) {
  const { saving, error, change, prompt } = useSharing(onChanged);
  if (share !== null) return null;
  return (
    <section className={cn("rounded-2xl border border-primary/20 bg-primary/5 p-4", className)}>
      {prompt || (
        <>
          <h2 className="flex items-center gap-2 font-fraunces text-lg font-medium"><MapPinned className="w-5 h-5 shrink-0 text-primary" />{t("Lend to readers near you?")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("They see your initials, your neighborhood or town and your books, never your name or address. You say yes or no each time someone asks.")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => change(true)} disabled={saving}>{t("Yes, share my books")}</Button>
            <Button size="sm" variant="ghost" onClick={() => change(false)} disabled={saving}>{t("No thanks")}</Button>
          </div>
        </>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}

// The same choice on the Profile page, where it can always be changed.
export function ShareNearbyRow() {
  const [now, setNow] = useRemembered("sharing-nearby", null);
  useEffect(() => { loadSharing().then(setNow).catch((e) => console.error("Could not load sharing nearby", e)); }, [setNow]);
  const { saving, error, change, prompt } = useSharing(setNow);
  if (!now) return null;
  return (
    <div>
      <SettingRow
        title={t("Share my books with readers near me")}
        note={now.share
          ? t("On the map, readers see your initials and books around {area}, never your name or address. You approve every request.", { area: now.area })
          : t("Only your friends and groups see your books.")}
        error={error}
      >
        <Switch checked={!!now.share} onCheckedChange={change} disabled={saving} aria-label={t("Share my books with readers near me")} />
      </SettingRow>
      {prompt && <div className="px-5">{prompt}</div>}
    </div>
  );
}
