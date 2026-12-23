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
import { t } from "@/i18n";

const locationCategories = [
  { value: "home", label: t("Home"), icon: Home, description: t("Your primary residence") },
  { value: "office", label: t("Office"), icon: Building, description: t("Workplace or office") },
  { value: "vacation", label: t("Vacation Home"), icon: Plane, description: t("Holiday or vacation property") },
  { value: "school", label: t("School / University"), icon: School, description: t("Educational institution") },
  { value: "community", label: t("Community Center"), icon: BookOpen, description: t("Library or community space") },
  { value: "other", label: t("Other"), icon: MapPin, description: t("Custom location") },
];

export default function LibrarySetupModal({ library, onSaved, onClose, ownerEmail, ownerName, ownerUsername }) {
  const [form, setForm] = useState({
    name: library?.name || "",
    description: library?.description || "",
    address: library?.address || "",
    is_public: library?.is_public || false,
    visibility: library?.visibility || "friends_only",
  });
  const [category, setCategory] = useState(library?.category || "home");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);

  const geocodeAddress = async (addr) => {
    if (!addr.trim()) return { lat: null, lng: null };
    setGeocoding(true);
    const res = await api.functions.invoke('geocode', { address: addr });
    setGeocoding(false);
    if (res.data?.found) return { lat: res.data.lat, lng: res.data.lng };
    return { lat: null, lng: null };
  };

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
    let coords = { lat: library?.lat || null, lng: library?.lng || null };
    if (form.address && form.address !== library?.address) {
      coords = await geocodeAddress(form.address);
    }

    // Generate unique slug for each location (location name only, username is separate in URL)
    const locationName = form.name || ownerName || t("My Shelf");
    // Hebrew names have no Latin letters to build a slug from, so fall back to the category.
    const locationSlug = generateSlug(locationName) || category;
    // For new libraries, create a unique slug; for existing, keep the same
    const slug = library?.slug || locationSlug;
    const payload = { ...form, ...coords, slug, owner_email: ownerEmail, owner_name: ownerName, owner_username: ownerUsername || null, category };
    let saved;
    if (library?.id) {
      saved = await api.entities.Library.update(library.id, payload);
    } else {
      saved = await api.entities.Library.create(payload);
    }
    onSaved(saved);
  };

  const selectedCategory = locationCategories.find(c => c.value === category);
  const IconComponent = selectedCategory?.icon || Home;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">{library ? t("Edit Location") : t("Add New Location")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-4">
          <div>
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
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Location Name")}</Label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t("e.g. Home, Office, Vacation Home")}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Description")}</Label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={t("Tell neighbors about your collection...")}
              rows={3}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Address (for discovery)")}</Label>
            <AddressAutocomplete
              value={form.address}
              onChange={(val) => setForm({ ...form, address: val })}
              placeholder={t("e.g. 123 Main St, Brooklyn, NY")}
            />
            <p className="text-xs text-muted-foreground mt-1">{t("Used only for distance search — your full address is never shown to others.")}</p>
          </div>

        </div>

        <div className="flex gap-2 p-5 border-t border-border">
          <Button variant="outline" onClick={onClose} className="flex-1">{t("Cancel")}</Button>
          <Button
            onClick={handleSave}
            disabled={saving || geocoding}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving || geocoding ? <Loader2 className="w-4 h-4 animate-spin" /> : library ? t("Save Changes") : t("Add Location")}
          </Button>
        </div>
      </div>
    </div>
  );
}