import { useState } from "react";
import { api } from "@/api/client";
import { SettingRow } from "@/components/profile/SettingRow";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { useAuth } from "@/lib/AuthContext";

// The pickup address we remember from the last book they left for someone. Only they see it.
export default function PickupPlaceRow() {
  const { user, updateUser } = useAuth();
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const place = user.pickup_place?.text;
  if (!place) return null;

  const forget = async () => {
    if (!(await confirm({ title: t("Delete your pickup address?"), confirmText: t("Delete") }))) return;
    setDeleting(true);
    setError("");
    try {
      await api.functions.invoke("arrangeHandover", { action: "forget" });
      updateUser({ pickup_place: null });
    } catch (e) {
      console.error("Could not delete the pickup address", e);
      setError(t("Something went wrong. Please try again."));
      setDeleting(false);
    }
  };

  return (
    <SettingRow
      title={t("Pickup address")}
      note={<><span dir="auto" className="block text-foreground break-words">{place}</span>{t("Only you see this. We offer it when you lend a book, and send it only when you say so.")}</>}
      error={error}
    >
      <Button variant="outline" size="sm" onClick={forget} disabled={deleting}>{t("Delete")}</Button>
    </SettingRow>
  );
}
