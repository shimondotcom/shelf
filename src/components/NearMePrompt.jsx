import { useState } from "react";
import { api } from "@/api/client";
import AddressAutocomplete from "./AddressAutocomplete";
import { Button } from "@/components/ui/button";
import { t, tServer } from "@/i18n";

// Asked the first time someone picks "Near me" on Browse: where they are.
export default function NearMePrompt({ onSaved }) {
  const [place, setPlace] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (e) => {
    e.preventDefault();
    if (!place.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.functions.invoke("setArea", { place: place.trim() });
      await onSaved();
    } catch (err) {
      console.error("Failed to save the area", err);
      setError(tServer(err?.response?.data?.error) || t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="max-w-md mx-auto py-8 space-y-3">
      <h3 className="font-fraunces text-lg font-medium text-center">{t("What neighborhood or town are you in?")}</h3>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <AddressAutocomplete value={place} onChange={setPlace} placeholder={t("e.g. Park Slope, Brooklyn")} />
        </div>
        <Button type="submit" disabled={saving || !place.trim()}>{t("Save")}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">{t("Friends see this area, also on a map. People in your groups only see whether you're near them. We never keep a street address.")}</p>
    </form>
  );
}
