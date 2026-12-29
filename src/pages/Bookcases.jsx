import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Clock, ExternalLink, LocateFixed, Navigation, Search, X } from "lucide-react";
import { api } from "@/api/client";
import BrowseHeader from "@/components/BrowseHeader";
import PhoneHeader from "@/components/PhoneHeader";
import BookcaseMap, { hasMap } from "@/components/BookcaseMap";
import LandingHeader from "@/components/landing/LandingHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookcaseName, bookcasePlace, directionsUrl, searchBookcases, sortBookcases } from "@/lib/bookcases";
import { useShowsSidebar } from "@/lib/navigation";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { cn } from "@/lib/utils";
import { lang, locale, rich, t } from "@/i18n";

// More than this are drawn while scrolling.
const STEP = 60;

const distance = (meters) => {
  const near = meters < 950;
  return new Intl.NumberFormat(locale, { style: "unit", unit: near ? "meter" : "kilometer", maximumFractionDigits: meters < 9500 ? 1 : 0 })
    .format(near ? Math.max(10, Math.round(meters / 10) * 10) : meters / 1000);
};

// Links on OpenStreetMap are typed by anyone, so only ordinary web addresses open.
const isWebAddress = (url) => /^https?:\/\//i.test(url || "");

function Details({ bookcase }) {
  return (
    <div className="px-4 pb-4 space-y-3 text-sm">
      {bookcase.photo && (
        <figure>
          <img src={bookcase.photo} alt="" className="w-full max-h-64 object-cover rounded-xl bg-muted" />
          {bookcase.photo_credit && (
            <figcaption className="mt-1 text-xs text-muted-foreground">
              <a href={bookcase.photo_page} target="_blank" rel="noopener noreferrer" className="hover:underline" dir="auto">{t("Photo: {credit}", { credit: bookcase.photo_credit })}</a>
            </figcaption>
          )}
        </figure>
      )}
      {bookcase.about && <p dir="auto" className="leading-relaxed">{bookcase.about}</p>}
      {bookcase.hours && <p className="flex items-center gap-2 text-muted-foreground"><Clock className="w-4 h-4 shrink-0" /><bdi>{bookcase.hours}</bdi></p>}
      <div className="flex flex-wrap gap-2">
        <Button asChild className="gap-2"><a href={directionsUrl(bookcase)} target="_blank" rel="noopener noreferrer"><Navigation className="w-4 h-4" />{t("Directions")}</a></Button>
        {isWebAddress(bookcase.website) && (
          <Button asChild variant="outline" className="gap-2"><a href={bookcase.website} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-4 h-4" />{t("Website")}</a></Button>
        )}
      </div>
    </div>
  );
}

function Row({ bookcase, open, onToggle }) {
  const el = useRef(null);
  useEffect(() => { if (open) el.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [open]);
  const place = bookcasePlace(bookcase, lang);
  return (
    <li ref={el} className={cn("border-b border-border scroll-my-2", open && "bg-card")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full min-touch px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-card">
        <span className="min-w-0">
          <span className="block font-medium truncate" dir="auto">{bookcaseName(bookcase, lang) || t("Street bookcase")}</span>
          {place && <span className="block text-sm text-muted-foreground truncate" dir="auto">{place}</span>}
        </span>
        {bookcase.meters !== undefined && <span className="shrink-0 text-sm text-muted-foreground">{distance(bookcase.meters)}</span>}
      </button>
      {open && <Details bookcase={bookcase} />}
    </li>
  );
}

// /bookcases: the public street bookcases of Israel on a map, for anyone. Signs at the bookcases
// have this address printed on them, and stickers in books open /bookcases/<id>.
export default function Bookcases() {
  const { id } = useParams();
  // Signed in, it's the other side of Browse, with the app's menu around it.
  const inApp = useShowsSidebar();
  const navigate = useNavigate();
  const [all, setAll] = useRemembered("bookcases", []);
  const [state, setState] = useState(() => (isRemembered("bookcases") ? "ready" : "loading"));
  const [query, setQuery] = useState("");
  const [me, setMe] = useState(null);
  const [locating, setLocating] = useState(false);
  const [noLocation, setNoLocation] = useState(false);
  const [mapWorks, setMapWorks] = useState(hasMap);
  const [limit, setLimit] = useState(STEP);

  const load = useCallback(async () => {
    try {
      const { data } = await api.functions.invoke("getBookcases");
      setAll(data.bookcases);
      setState("ready");
    } catch (e) {
      console.error("Failed to load the bookcases", e);
      setState((was) => (was === "ready" ? was : "error"));
    }
  }, [setAll]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const before = document.title;
    document.title = `${t("Street bookcases")} · Shelf`;
    return () => { document.title = before; };
  }, []);

  const picked = useMemo(() => all.find((b) => b.id === id?.toLowerCase()) || null, [all, id]);
  const shown = useMemo(() => sortBookcases(searchBookcases(all, query), me, lang), [all, query, me]);
  // The open one is on top when the list is too long for it to be drawn yet.
  const rows = shown.slice(0, limit);
  const listed = picked && !rows.some((b) => b.id === picked.id) ? [picked, ...rows] : rows;

  const pick = (next) => navigate(next ? `/bookcases/${next}` : "/bookcases", { replace: true });
  const search = (text) => {
    setQuery(text);
    setLimit(STEP);
    if (id) pick(null);
  };

  // Used in this browser only: it's never sent to Shelf.
  const findMe = () => {
    setLocating(true);
    setNoLocation(false);
    const failed = () => { setLocating(false); setNoLocation(true); };
    if (!navigator.geolocation) { failed(); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id) pick(null);
      setQuery("");
      setLimit(STEP);
      setMe({ lat: coords.latitude, lng: coords.longitude });
      setLocating(false);
    }, failed, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  };

  const onScroll = ({ currentTarget: el }) => {
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 600 && limit < shown.length) setLimit((n) => n + STEP);
  };

  const showMap = mapWorks && state === "ready" && all.length > 0;
  const searchBox = (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input value={query} onChange={(e) => search(e.target.value)} placeholder={t("City or street")} aria-label={t("City or street")} className="ps-9 pe-9" />
          {query && <button type="button" onClick={() => search("")} aria-label={t("Clear search")} className="absolute end-0 top-0 h-full px-3 text-muted-foreground"><X className="w-4 h-4" /></button>}
        </div>
        <Button variant="outline" className="gap-2 shrink-0 h-auto" onClick={findMe} disabled={locating}>
          <LocateFixed className={cn("w-4 h-4", locating && "animate-pulse")} />{t("Near me")}
        </Button>
      </div>
      {noLocation && <p role="status" className="text-sm text-muted-foreground">{t("We couldn't get your location. Search for your city or street instead.")}</p>}
    </div>
  );
  const about = <p className="text-sm text-muted-foreground">{t("Take a book, leave a book. Free for everyone.")}</p>;

  return (
    <div className={cn("bg-background flex flex-col", inApp ? "h-[calc(100svh-64px-env(safe-area-inset-bottom)-env(safe-area-inset-top))] md:h-[calc(100svh-48px)]" : "h-[100svh]")}>
      {inApp ? <PhoneHeader /> : <LandingHeader wide />}
      {inApp && (
        <BrowseHeader side="shelves" className="w-full max-w-[1400px] mx-auto px-4 lg:px-8 pt-3 md:pt-6 pb-3 md:pb-4"
          title={<div className="hidden md:block"><h1 className="font-fraunces text-2xl font-medium">{t("Street bookcases")}</h1>{about}</div>} />
      )}
      <div className={cn("flex-1 min-h-0 flex flex-col", inApp && "w-full max-w-[1400px] mx-auto md:px-4 lg:px-8 md:pb-6")}>
      <main className={cn("flex-1 min-h-0 flex flex-col border-t border-border", showMap && "md:flex-row-reverse", inApp && "md:border md:rounded-2xl md:overflow-hidden md:bg-card")}>
        {showMap && (
          <BookcaseMap shown={shown} picked={picked} me={me} onPick={pick} onFail={() => setMapWorks(false)} className="h-[45%] shrink-0 md:h-auto md:shrink md:flex-1" />
        )}
        <section className={cn("flex-1 min-h-0 flex flex-col", showMap ? "md:flex-none md:w-[340px] lg:w-[380px] md:border-e border-border" : "w-full max-w-2xl mx-auto")}>
          <div className="px-4 py-3 md:p-4 border-b border-border space-y-3">
            {!inApp && <div><h1 className="text-xl md:text-2xl font-semibold">{t("Street bookcases")}</h1>{about}</div>}
            {searchBox}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto" onScroll={onScroll}>
            {state === "loading" && <div className="flex justify-center py-16"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>}
            {state === "error" && (
              <div className="py-16 px-4 text-center space-y-4">
                <p className="text-muted-foreground">{t("The bookcases didn't load.")}</p>
                <Button variant="outline" onClick={() => { setState("loading"); load(); }}>{t("Try again")}</Button>
              </div>
            )}
            {state === "ready" && (
              <>
                {!shown.length && <p className="py-10 px-4 text-center text-muted-foreground">{t("No street bookcase found there.")}</p>}
                <ul>
                  {listed.map((b) => <Row key={b.id} bookcase={b} open={b.id === picked?.id} onToggle={() => pick(b.id === picked?.id ? null : b.id)} />)}
                </ul>
                <div className="p-4 space-y-3 text-sm text-muted-foreground safe-bottom">
                  {!inApp && <p>{rich("Have books at home too? <0>Lend them to friends with Shelf</0>.", {}, [<Link to="/" className="text-primary font-medium hover:underline" />])}</p>}
                  <p className="text-xs">
                    {rich("Part of the list comes from <0>OpenStreetMap contributors</0>, a free map anyone can edit. Is one missing or gone? <1>Tell them here</1>.", {}, [
                      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline" />,
                      <a href={`https://www.openstreetmap.org/note/new${picked || me ? `#map=18/${(picked || me).lat}/${(picked || me).lng}` : "#map=8/31.9/34.9"}`} target="_blank" rel="noopener noreferrer" className="underline" />,
                    ])}
                  </p>
                </div>
              </>
            )}
          </div>
        </section>
      </main>
      </div>
    </div>
  );
}
