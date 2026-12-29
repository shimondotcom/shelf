import { useEffect, useMemo, useState } from "react";
import { Loader2, LocateFixed, MapPin } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { placeArea, placeName } from "@/lib/bookcaseName";
import { t, tServer } from "@/i18n";

const SHOWN = 30;

// Close enough for putting a list in order.
const apart = (a, b) => ((a.lat - b.lat) ** 2) + (((a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) ** 2);

// Which street bookcase is the book at? The nearest are found here in the browser, so where the
// person is never leaves their phone.
export default function ChooseBookcase({ onChoose, onClose }) {
  const [places, setPlaces] = useState(null);
  const [query, setQuery] = useState("");
  const [here, setHere] = useState(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let open = true;
    api.functions.invoke("getBookcases", {})
      .then(({ data }) => { if (open) setPlaces(data.bookcases); })
      .catch((e) => { console.error("bookcases", e); if (open) setError(t("Something went wrong. Please try again.")); });
    return () => { open = false; };
  }, []);

  const locate = () => {
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setHere({ lat: coords.latitude, lng: coords.longitude }); setLocating(false); },
      () => { setError(t("We couldn't tell where you are. Search for the street or city instead.")); setLocating(false); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const text = (p) => [p.name, p.name_he, p.address, p.city, p.city_he].join(" ").toLowerCase();
    const list = (places || []).filter((p) => words.every((w) => text(p).includes(w)));
    return (here ? [...list].sort((a, b) => apart(here, a) - apart(here, b)) : list).slice(0, SHOWN);
  }, [places, query, here]);

  const choose = async (id) => {
    setSaving(id);
    setError("");
    try { await onChoose(id); } catch (e) {
      setError(tServer(e?.message) || t("Something went wrong. Please try again."));
      setSaving("");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-w-md max-h-[90dvh] flex flex-col gap-3 p-4 sm:p-6 max-sm:rounded-xl max-sm:w-[calc(100%-1.5rem)]">
        <DialogHeader><DialogTitle className="text-start pe-8">{t("Which bookcase are you leaving it at?")}</DialogTitle></DialogHeader>
        {navigator.geolocation && (
          <Button className="h-11 gap-2" onClick={locate} disabled={locating || !places}>
            {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />} {t("Show the nearest")}
          </Button>
        )}
        <Input dir={query ? "auto" : undefined} className="h-11 text-base" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Street or city")} aria-label={t("Street or city")} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <ul className="min-h-0 flex-1 overflow-y-auto -mx-1 px-1 divide-y divide-border">
          {!places && !error && <li className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></li>}
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={!!saving} onClick={() => choose(p.id)} className="w-full flex items-center gap-3 py-3 text-start">
                {saving === p.id ? <Loader2 className="w-4 h-4 shrink-0 animate-spin" /> : <MapPin className="w-4 h-4 shrink-0 text-primary" />}
                <span className="min-w-0">
                  <span className="block font-medium leading-tight"><bdi>{placeName(p)}</bdi></span>
                  <span className="block text-sm text-muted-foreground truncate"><bdi>{placeArea(p)}</bdi></span>
                </span>
              </button>
            </li>
          ))}
          {places && shown.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">{t("No bookcase here yet.")}</li>}
        </ul>
        <p dir="ltr" className="text-xs text-muted-foreground text-center">© OpenStreetMap contributors</p>
      </DialogContent>
    </Dialog>
  );
}
