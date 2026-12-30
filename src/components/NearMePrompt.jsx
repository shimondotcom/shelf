import { useState } from "react";
import { api } from "@/api/client";
import AddressAutocomplete from "./AddressAutocomplete";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { t, tServer } from "@/i18n";

// Where they are, asked when they pick "Near me" on Browse or answer AreaHint. town: Shelf knows only that much,
// so it asks for the neighborhood in it.
export default function NearMePrompt({ onSaved, onClose, note, town, className }) {
  const [place, setPlace] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (e) => {
    e.preventDefault();
    if (!place.trim()) return;
    setSaving(true);
    setError("");
    try {
      const typed = place.trim();
      const { data } = await api.functions.invoke("setArea", { place: town && !typed.includes(town) ? `${typed}, ${town}` : typed });
      if (town && data.area === town) { setError(t("We couldn't find that place.")); return; }
      await onSaved();
    } catch (err) {
      console.error("Failed to save the area", err);
      setError(tServer(err?.response?.data?.error) || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className={cn("max-w-md mx-auto py-8 space-y-3", className)}>
      <h3 className="font-fraunces text-lg font-medium text-center">{town ? t("What neighborhood of {area} are you in?", { area: town }) : t("What neighborhood or town are you in?")}</h3>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <AddressAutocomplete value={place} onChange={setPlace} placeholder={town ? undefined : t("e.g. Park Slope, Brooklyn")} />
        </div>
        <Button type="submit" disabled={saving || !place.trim()}>{t("Save")}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">{note || t("Friends see this area. People in your groups only see whether you're near them. No street needed.")}</p>
      {onClose && <Button type="button" size="sm" variant="ghost" className="-ms-3" onClick={onClose}>{t("Not now")}</Button>}
    </form>
  );
}
