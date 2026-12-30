import { useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { api } from "@/api/client";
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
import { t } from "@/i18n";

const GOAL = 5; // as in functions/shared/groupGoal.ts

export default function CreateGroupModal({ onCreated, onClose }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [upgrade, setUpgrade] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t("Give your group a name."));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.functions.invoke("createLendingGroup", {
        name: name.trim(),
        description: description.trim(),
      });
      onCreated?.(res.data?.group);
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t("Could not create the group."));
      setUpgrade(!!e2?.data?.upgrade);
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-fraunces">{t("Start a lending group")}</DialogTitle>
          <DialogDescription>
            {t("You will be its first admin. People join with an invite link, which members can share too, or when an admin approves them.")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-3 rounded-xl bg-primary/10 p-3">
          <UserPlus className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium">{t("It opens when {goal} friends join", { goal: GOAL })}</p>
            <p className="text-muted-foreground mt-0.5">{t("Then you can all borrow from each other. We'll give you a message to send them.")}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="group-name">{t("Group name")}</Label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("Congregation Beth Shalom")}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="group-description">{t("Description (optional)")}</Label>
            <Textarea
              id="group-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("Books shared among our synagogue community.")}
              rows={3}
            />
          </div>

          {error && (
            <p className="text-sm text-destructive">
              {error}
              {upgrade && <> <a href="/plan" className="underline font-medium">{t("See Shelf Plus")}</a></>}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
              {t("Create group")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}