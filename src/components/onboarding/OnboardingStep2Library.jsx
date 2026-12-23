import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import { t } from "@/i18n";

export default function OnboardingStep2Library({ user, onLibraryCreated }) {
  const [form, setForm] = useState({
    name: user?.full_name || t("My Shelf"),
    description: "",
    address: "",
    visibility: "friends_only",
  });
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    setSaving(true);

    // Geocode address if provided
    let coords = { lat: null, lng: null };
    if (form.address.trim()) {
      const geo = await api.functions.invoke("geocode", { address: form.address });
      if (geo.data?.found) {
        coords = { lat: geo.data.lat, lng: geo.data.lng };
      }
    }

    // Create library - use username as slug if available
    const slug = user.username || user.full_name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30);
    const library = await api.entities.Library.create({
      ...form,
      ...coords,
      slug,
      owner_email: user.email,
      owner_name: user.full_name,
      owner_username: user.username,
      is_public: form.visibility === "public",
    });

    setSaving(false);
    onLibraryCreated(library);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-fraunces text-2xl font-medium mb-1">{t("Create your shelf")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("Set up your personal library. Your shelf is visible only to friends you connect with.")}
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 space-y-4 mb-6">
        <div>
          <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Description (optional)")}</Label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder={t("A short note about your collection...")}
            rows={2}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Address (optional, for local discovery)")}</Label>
          <AddressAutocomplete
            value={form.address}
            onChange={(val) => setForm({ ...form, address: val })}
            placeholder={t("e.g. 123 Main St, Brooklyn, NY")}
          />
        </div>

      </div>

      <div className="flex gap-3">
        <Button
          onClick={handleCreate}
          disabled={saving}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Create My Library →")}
        </Button>
      </div>
    </div>
  );
}