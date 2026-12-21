import { useState } from "react";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export default function CreateGroupModal({ onCreated, onClose }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [upgrade, setUpgrade] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give your group a name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("createLendingGroup", {
        name: name.trim(),
        description: description.trim(),
      });
      onCreated?.(res.data?.group);
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || "Could not create the group.");
      setUpgrade(!!e2?.data?.upgrade);
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-fraunces">Start a lending group</DialogTitle>
          <DialogDescription>
            You will be its first admin. Anyone who joins has to be invited or approved by an admin.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="group-name">Group name</Label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Congregation Beth Shalom"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="group-description">Description (optional)</Label>
            <Textarea
              id="group-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Books shared among our synagogue community."
              rows={3}
            />
          </div>

          {error && (
            <p className="text-sm text-destructive">
              {error}
              {upgrade && <> <a href="/plan" className="underline font-medium">See Shelf Plus</a></>}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Create group
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}