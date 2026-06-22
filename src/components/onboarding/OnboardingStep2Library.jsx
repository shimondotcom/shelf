import { useState } from "react";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AddressAutocomplete from "@/components/AddressAutocomplete";

export default function OnboardingStep2Library({ user, addedBooks, onLibraryCreated, onBack }) {
  const [form, setForm] = useState({
    name: `${user?.full_name?.split(" ")[0] || "My"}'s Shelf`,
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
      const geo = await base44.functions.invoke("geocode", { address: form.address });
      if (geo.data?.found) {
        coords = { lat: geo.data.lat, lng: geo.data.lng };
      }
    }

    // Create library
    const library = await base44.entities.Library.create({
      ...form,
      ...coords,
      owner_email: user.email,
      owner_name: user.full_name,
      is_public: form.visibility === "public",
    });

    // Add books to library
    if (addedBooks.length > 0) {
      const qrBase = Date.now();
      await base44.entities.Book.bulkCreate(
        addedBooks.map((b, i) => ({
          ...b,
          library_id: library.id,
          status: "available",
          qr_code_id: `shelf-${qrBase + i}-${Math.random().toString(36).slice(2, 7)}`,
        }))
      );
    }

    setSaving(false);
    onLibraryCreated(library);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-fraunces text-2xl font-medium mb-1">Create your library</h1>
        <p className="text-muted-foreground text-sm">
          Give your shelf a name so friends know whose collection they're browsing.
          {addedBooks.length > 0 && ` Your ${addedBooks.length} book${addedBooks.length > 1 ? "s" : ""} will be added automatically.`}
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 space-y-4 mb-6">
        <div>
          <Label className="text-xs text-muted-foreground mb-1.5 block">Library Name *</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Alex's Shelf"
          />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground mb-1.5 block">Description (optional)</Label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="A short note about your collection..."
            rows={2}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground mb-1.5 block">Address (optional, for local discovery)</Label>
          <AddressAutocomplete
            value={form.address}
            onChange={(val) => setForm({ ...form, address: val })}
            placeholder="e.g. 123 Main St, Brooklyn, NY"
          />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground mb-2 block">Who can see your library?</Label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: "friends_only", icon: "🔒", label: "Friends Only", desc: "Only people you've connected with" },
              { value: "public", icon: "🌍", label: "Public", desc: "Anyone can browse your books" },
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

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack}>← Back</Button>
        <Button
          onClick={handleCreate}
          disabled={saving || !form.name.trim()}
          className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Library →"}
        </Button>
      </div>
    </div>
  );
}