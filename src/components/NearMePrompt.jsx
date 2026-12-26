import { useState } from "react";
import { api } from "@/api/client";
import AddressAutocomplete from "./AddressAutocomplete";
import { Button } from "@/components/ui/button";
import { t, tServer } from "@/i18n";

// Where they are, asked when they pick "Near me" on Browse or answer AreaHint.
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
      <h3 className="font-fraunces text-lg font-medium text-center">{t("What's your address or neighborhood?")}</h3>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <AddressAutocomplete value={place} onChange={setPlace} placeholder={t("e.g. Park Slope, Brooklyn")} />
        </div>
        <Button type="submit" disabled={saving || !place.trim()}>{t("Save")}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">{t("Only your friends see roughly where you are, also on a map. People in your groups just see whether you're near them. You share an exact address only when you arrange a pickup.")}</p>
    </form>
  );
}
