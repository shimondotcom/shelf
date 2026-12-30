import { useRef, useState } from "react";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { squarePhoto } from "@/lib/squarePhoto";
import { t } from "@/i18n";

// Choosing a photo that saves as soon as it's picked. `onSave` gets the cropped picture,
// or null to remove the current one. Render `input` somewhere on the page.
export function usePhotoPicker(onSave) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const save = async (file) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(file);
    } catch (e) {
      console.error("Could not save the photo:", e);
      setError(t("Couldn't save your photo. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = ""; // so the same file can be picked again
    if (!picked) return;
    let photo;
    try {
      photo = await squarePhoto(picked);
    } catch {
      setError(t("We couldn't open that picture. Try a JPG or PNG."));
      return;
    }
    await save(photo);
  };

  return {
    busy,
    error,
    pick: () => inputRef.current?.click(),
    remove: async () => {
      if (await confirm({ title: t("Remove this photo?"), confirmText: t("Remove photo") })) save(null);
    },
    input: <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />,
  };
}
