import { useRef, useState } from "react";
import { Camera, Loader2, User } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { squarePhoto } from "@/lib/squarePhoto";
import { t } from "@/i18n";

const LINK = "text-xs font-medium hover:underline disabled:opacity-60";

// The person's photo at the top of their profile. It saves as soon as they pick one.
// `children` go next to it, above the buttons.
export default function ProfilePhoto({ children }) {
  const { user, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const save = async (file) => {
    setBusy(true);
    setError(null);
    try {
      updateUser({ avatar_url: await api.auth.savePhoto(file) });
    } catch (e) {
      console.error("Could not save the profile photo:", e);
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

  const pick = () => inputRef.current?.click();
  const label = user.avatar_url ? t("Change photo") : t("Add a photo");

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      {/* The text button below does the same, so keyboards and screen readers skip this one */}
      <button
        type="button"
        onClick={pick}
        disabled={busy}
        tabIndex={-1}
        aria-hidden="true"
        className="relative w-20 h-20 rounded-full bg-accent flex items-center justify-center shrink-0"
      >
        {user.avatar_url
          ? <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
          : <User className="w-8 h-8 text-primary" />}
        <span className="absolute bottom-0 end-0 w-7 h-7 rounded-full bg-primary text-primary-foreground border-2 border-background flex items-center justify-center">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
        </span>
      </button>
      <div className="min-w-0">
        {children}
        <div className="flex flex-wrap gap-x-4 mt-1.5">
          <button type="button" className={`${LINK} text-primary`} onClick={pick} disabled={busy}>{busy ? t("Saving…") : label}</button>
          {user.avatar_url && !busy && (
            <button type="button" className={`${LINK} text-muted-foreground`} onClick={() => save(null)}>{t("Remove photo")}</button>
          )}
        </div>
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
    </>
  );
}
