import { useState } from "react";
import { MapPin, X } from "lucide-react";
import NearMePrompt from "./NearMePrompt";
import { t } from "@/i18n";

const CLOSED = "shelf_area_hint_closed";

// For someone whose friends are in different cities and who hasn't said where they are: one
// line on Browse. Closing it is for good.
export default function AreaHint({ onSaved }) {
  const [closed, setClosed] = useState(() => localStorage.getItem(CLOSED) === "true");
  const [asking, setAsking] = useState(false);
  if (closed) return null;
  if (asking) return <NearMePrompt onSaved={onSaved} />;

  const close = () => {
    localStorage.setItem(CLOSED, "true");
    setClosed(true);
  };
  return (
    <div className="flex items-start gap-2 mb-4 rounded-xl bg-muted px-3 py-2.5 text-sm">
      <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
      <p className="flex-1">
        {t("Your friends are in different cities.")}{" "}
        <button type="button" onClick={() => setAsking(true)} className="font-medium text-primary hover:underline">
          {t("Say where you are to see the books you can pick up first")}
        </button>
      </p>
      <button type="button" onClick={close} aria-label={t("Close")} className="p-0.5 text-muted-foreground hover:text-foreground">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
