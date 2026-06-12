import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import AddressAutocomplete from "./AddressAutocomplete";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LibrarySetupModal({ library, onSaved, onClose, ownerEmail, ownerName }) {
  const [form, setForm] = useState({
    name: library?.name || `${ownerName?.split(" ")[0]}'s Shelf` || "My Shelf",
    description: library?.description || "",
    address: library?.address || "",
    is_public: library?.is_public ?? true,
    visibility: library?.visibility || "public",
  });
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);

  const geocodeAddress = async (addr) => {
    if (!addr.trim()) return { lat: null, lng: null };
    setGeocoding(true);
    const res = await base44.functions.invoke('geocode', { address: addr });
    setGeocoding(false);
    if (res.data?.found) return { lat: res.data.lat, lng: res.data.lng };
    return { lat: null, lng: null };
  };

  const handleSave = async () => {
    setSaving(true);
    let coords = { lat: library?.lat || null, lng: library?.lng || null };
    if (form.address && form.address !== library?.address) {
      coords = await geocodeAddress(form.address);
    }

    const payload = { ...form, ...coords, owner_email: ownerEmail, owner_name: ownerName };
    let saved;
    if (library?.id) {
      saved = await base44.entities.Library.update(library.id, payload);
    } else {
      saved = await base44.entities.Library.create(payload);
    }
    onSaved(saved);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-fraunces text-xl font-medium">{library ? "Edit Library" : "Create Your Library"}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Library Name *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Alex's Shelf"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Description</Label>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Tell neighbors about your collection..."
              rows={3}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Address (for discovery)</Label>
            <AddressAutocomplete
              value={form.address}
              onChange={(val) => setForm({ ...form, address: val })}
              placeholder="e.g. 123 Main St, Brooklyn, NY"
            />
            <p className="text-xs text-muted-foreground mt-1">Used only for distance search — your full address is never shown to others.</p>
          </div>

          {/* Visibility */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Who can see your library?</Label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: "public", icon: "🌍", label: "Public", desc: "Anyone can browse your books" },
                { value: "friends_only", icon: "🔒", label: "Friends Only", desc: "Only people you've connected with" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setForm({ ...form, visibility: opt.value })}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    form.visibility === opt.value
                      ? "border-primary bg-accent"
                      : "border-border bg-background hover:bg-muted/50"
                  }`}
                >
                  <div className="text-lg mb-1">{opt.icon}</div>
                  <div className="text-sm font-medium">{opt.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2 p-5 border-t border-border">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
          <Button
            onClick={handleSave}
            disabled={saving || geocoding || !form.name.trim()}
            className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving || geocoding ? <Loader2 className="w-4 h-4 animate-spin" /> : library ? "Save Changes" : "Create Library"}
          </Button>
        </div>
      </div>
    </div>
  );
}