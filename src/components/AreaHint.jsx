import { useState } from "react";
import { MapPin, X } from "lucide-react";
import NearMePrompt from "./NearMePrompt";
import { t } from "@/i18n";

// One line on Browse asking where someone is: those who haven't said, and on the shelves map
// those who gave only a city (`town`). Closing it is for good.
export default function AreaHint({ onSaved, town = "" }) {
  const CLOSED = town ? "shelf_town_hint_closed" : "shelf_area_hint_closed";
  const [closed, setClosed] = useState(() => localStorage.getItem(CLOSED) === "true");
  const [asking, setAsking] = useState(false);
  if (closed) return null;
  if (asking) return <NearMePrompt onSaved={async () => { await onSaved(); setAsking(false); }} />;

  const close = () => {
    localStorage.setItem(CLOSED, "true");
    setClosed(true);
  };
  return (
    <div className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm">
      <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-muted-foreground" />
      <p className="flex-1">
        {town ? t("You and your friends are all at the middle of {town}.", { town }) : t("Shelf is for books near you.")}{" "}
        <button type="button" onClick={() => setAsking(true)} className="font-medium text-primary hover:underline">
          {town ? t("Add your neighborhood") : t("Add your neighborhood or town")}
        </button>
      </p>
      <button type="button" onClick={close} aria-label={t("Close")} className="p-0.5 text-muted-foreground hover:text-foreground">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
