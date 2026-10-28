import { useEffect, useState } from "react";
import { Loader2, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// Owner-side control: pick which of my groups may see and request this book.
export default function ShareToGroupsModal({ book, onSaved, onClose }) {
  const [groups, setGroups] = useState(null);
  const [selected, setSelected] = useState(book.shared_group_ids || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await base44.functions.invoke("getMyGroups", {});
        setGroups(res.data?.groups || []);
      } catch (e) {
        setError(e?.message || "Could not load your groups.");
        setGroups([]);
      }
    })();
  }, []);

  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("shareBookWithGroups", {
        book_id: book.id,
        group_ids: selected,
      });
      onSaved?.(res.data?.book);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Could not update sharing.");
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-fraunces">Share with groups</DialogTitle>
          <DialogDescription>
            Members of the groups you pick can see "{book.title}" and ask to borrow it. You still approve each
            request.
          </DialogDescription>
        </DialogHeader>

        {groups === null ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You are not in any lending groups yet. Join or create one first.
          </p>
        ) : (
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wide">Your groups</Label>
            <ul className="space-y-1.5">
              {groups.map((g) => {
                const active = selected.includes(g.id);
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => toggle(g.id)}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        active ? "border-primary bg-primary/5" : "border-border hover:bg-accent/50",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{g.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {g.memberCount} {g.memberCount === 1 ? "member" : "members"}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 w-5 h-5 rounded border flex items-center justify-center",
                          active ? "bg-primary border-primary text-primary-foreground" : "border-border",
                        )}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || groups === null}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Save sharing
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}