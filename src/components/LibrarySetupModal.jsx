import { useState } from "react";
import { X, Loader2, Home, Building, Plane, School, BookOpen, MapPin } from "lucide-react";
import AddressAutocomplete from "./AddressAutocomplete";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t, tServer } from "@/i18n";

const locationCategories = [
  { value: "home", label: t("Home"), icon: Home, description: t("Your primary residence") },
  { value: "office", label: t("Office"), icon: Building, description: t("Workplace or office") },
  { value: "vacation", label: t("Vacation Home"), icon: Plane, description: t("Holiday or vacation property") },
  { value: "school", label: t("School / University"), icon: School, description: t("Educational institution") },
  { value: "community", label: t("Community Center"), icon: BookOpen, description: t("Library or community space") },
  { value: "other", label: t("Other"), icon: MapPin, description: t("Custom location") },
];

// `single`: it's their only shelf, so nothing here speaks of locations.
export default function LibrarySetupModal({ library, single, onSaved, onClose, ownerEmail, ownerName, ownerUsername }) {
  const [form, setForm] = useState({
    name: library?.name || "",
    description: library?.description || "",
    is_public: library?.is_public || false,
    visibility: library?.visibility || "friends_only",
  });
  const [category, setCategory] = useState(library?.category || (library ? "home" : "other"));
  const [saving, setSaving] = useState(false);
  const [area, setArea] = useState(library?.address || "");
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null); // a new shelf whose area wasn't found yet

  const generateSlug = (name) => {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 40);
  };

  const handleCategoryChange = (value) => {
    setCategory(value);
    const cat = locationCategories.find(c => c.value === value);
    if (cat && !library) {
      setForm({ ...form, name: cat.label });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    const existing = library || created;

    // Generate unique slug for each location (location name only, username is separate in URL)
    const locationName = form.name || (library ? ownerName : "") || t("My Shelf");
    // Hebrew names have no Latin letters to build a slug from, so fall back to the category.
    const locationSlug = generateSlug(locationName) || category;
    // For new libraries, create a unique slug; for existing, keep the same
    const slug = existing?.slug || locationSlug;
    const payload = { ...form, name: locationName, slug, owner_email: ownerEmail, owner_name: ownerName, owner_username: ownerUsername || null, category };
    try {
      let saved = existing?.id
        ? await api.entities.Library.update(existing.id, payload)
        : await api.entities.Library.create(payload);
      if (!library) setCreated(saved);
      // Only the server saves where it is, and only the neighborhood or town.
      if (area.trim() !== (library?.address || "")) {
        const { data } = await api.functions.invoke("setArea", { library_id: saved.id, place: area.trim() });
        saved = { ...saved, address: data.area };
      }
      onSaved(saved);
    } catch (e) {
      console.error("Failed to save the shelf", e);
      setError(tServer(e?.response?.data?.error) || t("Something went wrong. Please try again."));
      setSaving(false);
    }
  };

  const selectedCategory = locationCategories.find(c => c.value === category);
  const onlyShelf = library && single;

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-md shadow-xl flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <h2 className="font-fraunces text-xl font-medium">{!library ? t("Add New Location") : single ? t("Shelf settings") : t("Edit Location")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="window-body p-5 space-y-4">
          {!onlyShelf && <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Location Type")}</Label>
            <Select value={category} onValueChange={handleCategoryChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("Select a location type")} />
              </SelectTrigger>
              <SelectContent>
                {locationCategories.map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    <div className="flex items-center gap-2">
                      <cat.icon className="w-4 h-4" />
                      {cat.label}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedCategory && (
              <p className="text-xs text-muted-foreground mt-1">{selectedCategory.description}</p>
            )}
          </div>}

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{onlyShelf ? t("Shelf name") : t("Location Name")}</Label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t("e.g. Home, Office, Vacation Home")}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Description")}</Label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={t("Tell neighbors about your collection...")}
              rows={3}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Neighborhood or town")}</Label>
            <AddressAutocomplete
              value={area}
              onChange={setArea}
              placeholder={t("e.g. Park Slope, Brooklyn")}
            />
            <p className="text-xs text-muted-foreground mt-1">{t("Friends see this area. People in your groups only see whether you're near them. No street needed.")}</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>

        <div className="flex gap-2 p-5 border-t border-border shrink-0">
          <Button variant="outline" onClick={onClose} className="flex-1">{t("Cancel")}</Button>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : library ? t("Save Changes") : t("Add Location")}
          </Button>
        </div>
      </div>
    </div>
  );
}