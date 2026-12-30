import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BookOpen, ChevronRight, Clock, ExternalLink, LocateFixed, MapPin, Navigation, Plus, Search, X } from "lucide-react";
import { api } from "@/api/client";
import BrowseHeader from "@/components/BrowseHeader";
import PhoneHeader from "@/components/PhoneHeader";
import BookcaseMap, { findPlace, hasMap } from "@/components/BookcaseMap";
import { AddBookshelf, BookcaseTools, startAdding } from "@/components/BookcaseTools";
import NeighborhoodShelf from "@/components/NeighborhoodShelf";
import { applyBookFilters } from "@/components/BookFilterBar";
import MapSheet, { MIDDLE } from "@/components/MapSheet";
import NearMePrompt from "@/components/NearMePrompt";
import ShareNearby from "@/components/ShareNearby";
import LandingHeader from "@/components/landing/LandingHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookcaseName, bookcasePlace, boundsOf, cityName, directionsUrl, metersBetween, placeIn, searchBookcases, sortBookcases } from "@/lib/bookcases";
import { circleLabel, circlePlace, circleTitle, knownShelves, loadCircles } from "@/lib/nearby";
import { sawMap } from "@/lib/firstVisit";
import { getFeed } from "@/lib/preload";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/lib/AuthContext";
import { useShowsSidebar } from "@/lib/navigation";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { cn } from "@/lib/utils";
import { lang, locale, rich, t, tn } from "@/i18n";

// More than this are drawn while scrolling.
const STEP = 60;
const FAR = 50000; // metres
const NEAR = 10000; // as far as people borrow from readers nearby (NEAR_KM in functions/shared/area.ts)
const NONE = [];
const NO_HOOD = "shelf_map_hood_closed";
const NOT_NOW = "shelf_map_area_closed";

const distance = (meters) => {
  const near = meters < 950;
  return new Intl.NumberFormat(locale, { style: "unit", unit: near ? "meter" : "kilometer", maximumFractionDigits: meters < 9500 ? 1 : 0 })
    .format(near ? Math.max(10, Math.round(meters / 10) * 10) : meters / 1000);
};

// Links on OpenStreetMap are typed by anyone, so only ordinary web addresses open.
const isWebAddress = (url) => /^https?:\/\//i.test(url || "");

function Details({ bookcase, onChanged }) {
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
        <BookcaseTools bookcase={bookcase} onChanged={onChanged} />
      </div>
    </div>
  );
}

function Row({ bookcase, distances, open, onToggle, onChanged }) {
  const el = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    // Once the sheet it's in on a phone has come up.
    const wait = setTimeout(() => el.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 320);
    return () => clearTimeout(wait);
  }, [open]);
  const place = bookcasePlace(bookcase, lang);
  return (
    <li ref={el} className={cn("border-b border-border scroll-my-2", open && "bg-card")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full min-touch px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-card">
        <span className="min-w-0">
          <span className="block font-medium truncate" dir="auto">{bookcaseName(bookcase, lang) || t("Street bookcase")}</span>
          {place && <span className="block text-sm text-muted-foreground truncate" dir="auto">{place}</span>}
        </span>
        <span className="shrink-0 flex items-center gap-3">
          {distances && bookcase.meters !== undefined && <span className="text-sm text-muted-foreground">{distance(bookcase.meters)}</span>}
          {bookcase.photo && !open && <img src={bookcase.photo} alt="" loading="lazy" className="w-12 h-12 -my-1 object-cover rounded-lg bg-muted" />}
        </span>
      </button>
      {open && <Details bookcase={bookcase} onChanged={onChanged} />}
    </li>
  );
}

// A neighborhood where people lend from home. It opens their shelves.
function HomeRow({ circle, onOpen }) {
  const [{ who }] = circle.shelves;
  return (
    <li className="border-b border-border">
      <button type="button" onClick={(e) => onOpen(circle, { x: e.clientX, y: e.clientY })} className="w-full min-touch px-4 py-3 flex items-center gap-3 text-start hover:bg-card">
        <span aria-hidden="true" className="relative shrink-0 w-11 h-11 rounded-full bg-[#2f8f5b]/20 border border-[#2f8f5b]/50 flex items-center justify-center text-xs font-semibold text-primary">
          <bdi>{!circle.title && circle.shelves.length === 1 && who.length < 6 ? who : circle.shelves.length}</bdi>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium truncate" dir="auto">{circleTitle(circle)}</span>
          <span className="block text-sm text-muted-foreground truncate">
            {[circlePlace(circle), circleLabel(circle), tn(circle.books, "{count} book", "{count} books")].filter(Boolean).map((part, i) => <Fragment key={part}>{i > 0 && " · "}<bdi>{part}</bdi></Fragment>)}
          </span>
        </span>
        <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground rtl:rotate-180" />
      </button>
    </li>
  );
}

// Everyone they know in one row, and a button for only the friends or one group. The names are theirs to see
// already. Friends and groups were rows of their own, which read as if a friend weren't in the group.
function KnownRow({ circle, onOpen }) {
  const open = (e, part) => onOpen({ ...circle, part }, { x: e.clientX, y: e.clientY });
  const names = circle.shelves.map((s) => s.who);
  return (
    <div className="border-b border-border pb-3">
      <button type="button" onClick={(e) => open(e, null)} className="w-full min-touch px-4 pt-3 pb-2 flex items-center gap-3 text-start hover:bg-card">
        <span aria-hidden="true" className="shrink-0 w-11 h-11 rounded-full bg-[#2f8f5b]/20 border border-[#2f8f5b]/50 flex items-center justify-center text-xs font-semibold text-primary">{names.length}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium truncate">{names.map((who, i) => <Fragment key={who}>{i > 0 && ", "}<bdi>{who}</bdi></Fragment>)}</span>
          <span className="block text-sm text-muted-foreground truncate">{names.length > 1 && <>{circleLabel(circle)} · </>}{tn(circle.books, "{count} book", "{count} books")}</span>
        </span>
        <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground rtl:rotate-180" />
      </button>
      {circle.parts.length > 1 && (
        <div className="px-4 flex flex-wrap gap-2">
          {circle.parts.map((p) => <button key={p.id} type="button" onClick={(e) => open(e, p.id)} className="max-w-full truncate rounded-full border border-border px-3 py-1.5 text-sm hover:bg-card"><bdi>{p.title}</bdi></button>)}
        </div>
      )}
    </div>
  );
}

const FEW = 4; // neighborhoods shown before "Show all"
const squeeze = (s) => String(s || "").toLowerCase();

function Heading({ color, children }) {
  return <h2 className="px-4 pt-4 pb-1.5 flex items-center gap-2 text-sm font-semibold font-inter tracking-normal"><span aria-hidden="true" className={cn("w-2.5 h-2.5 rounded-full", color)} />{children}</h2>;
}

// /bookcases: public street bookcases on a map, for anyone, anywhere. Signs at the bookcases
// have this address printed on them, and stickers in books open /bookcases/<id>. Someone signed in also
// sees where people lend from home, as circles around a neighborhood (functions/shared/nearby.ts).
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
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState(null); // the middle of the map
  const [go, setGo] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [unknown, setUnknown] = useState(""); // what the map couldn't find either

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

  const [nearby, setNearby] = useRemembered("circles", { circles: [] });
  const [opened, setOpened] = useState(null); // { circle, from }
  const [allHomes, setAllHomes] = useState(false);
  const [feed, setFeed] = useRemembered("feed", { books: [], friendCount: 0, groupCount: 0 });
  const known = useMemo(() => (user && !query ? knownShelves(feed.books) : null), [user, feed, query]);
  const went = useRef("");
  const busy = useRef(false);
  busy.current = !!id || !!query || adding || !!me;
  const loadHomes = useCallback(async () => {
    try {
      const now = await loadCircles();
      setNearby(now);
      // It opens around where they live, also when they've just said so, unless they're already looking at something.
      const where = now.at ? `${now.at.lat},${now.at.lng}` : "none";
      if (now.at && went.current !== where && !busy.current) setGo({ ...now.at, zoom: 12.8 });
      went.current = where;
    } catch (e) { console.error("Failed to load the shelves nearby", e); }
  }, [setNearby]);
  useEffect(() => {
    if (!user) return;
    sawMap();
    loadHomes();
    getFeed().then(setFeed).catch((e) => console.error("Failed to load the books of people they know", e));
  }, [user?.email, loadHomes, setFeed]);
  // The place in the search box: one Shelf knows, or one the map found when they asked for it.
  const [looked, setLooked] = useState(null); // { query, name, lat, lng, zoom }
  const place = useMemo(() => {
    if (!query.trim()) return null;
    if (looked?.query === query) return looked;
    const areas = user ? nearby.circles.map((c) => { const [first, ...rest] = String(c.area || "").split(", "); return rest.length ? { ...c, area: first, city: rest.join(", ") } : { ...c, area: "", city: first }; }) : [];
    return placeIn([...all, ...areas], query, lang);
  }, [query, looked, all, user, nearby]);
  const circles = user ? nearby.circles : NONE;
  const homes = useMemo(() => {
    const words = squeeze(query).split(/\s+/).filter(Boolean);
    const named = (c) => words.every((w) => squeeze(c.area).includes(w));
    if (place) return sortBookcases(circles, place, lang).filter((c) => named(c) || c.meters <= NEAR);
    const found = circles.filter(named);
    return me ? sortBookcases(found, me, lang) : found;
  }, [circles, query, me, place]);
  // Where "near you" is: their location when the browser gives it, else the neighborhood or town they told Shelf.
  const here = me || (user && nearby.at) || null;
  const nearHomes = here && !query ? homes.filter((c) => metersBetween(here, c) <= NEAR) : homes;
  const farHomes = homes.filter((c) => !nearHomes.includes(c));
  const onlyMine = nearHomes.every((c) => c.mine && c.shelves.length === 1);
  const [noArea, setNoArea] = useState(() => localStorage.getItem(NOT_NOW) === "true");
  const askArea = !!user && nearby.at === null && !me && !query && !noArea;
  // Someone who shares, but said only which town.
  const [noHood, setNoHood] = useState(() => localStorage.getItem(NO_HOOD) === "true");
  const askHood = !!user && nearby.share === true && !!nearby.town && !query && !noHood;
  // Someone who types a title here goes on to the list of books.
  const titles = useMemo(() => (user && query.trim() ? applyBookFilters(feed.books, { query }) : []), [user, feed, query]);
  const openHome = (circle, from) => { if (!adding) setOpened({ circle, from }); };
  const at = opened ? homes.findIndex((c) => c.id === opened.circle.id) : -1;

  useEffect(() => {
    const before = document.title;
    document.title = `${t("Street bookcases")} · Shelf`;
    return () => { document.title = before; };
  }, []);

  // Back from signing in, to add one.
  useEffect(() => {
    if (!user || !params.get("add")) return;
    setAdding(true);
    setParams({}, { replace: true });
  }, [user, params, setParams]);

  const picked = useMemo(() => all.find((b) => b.id === id?.toLowerCase()) || null, [all, id]);
  const every = useMemo(() => sortBookcases(all, me, lang), [all, me]);
  // Those that fit the search. A place with hardly any also gets those around it.
  const shown = useMemo(() => {
    const found = searchBookcases(every, query);
    if (!place || found.length >= FEW) return found;
    const around = every.map((b) => ({ b, away: metersBetween(place, b) })).filter(({ b, away }) => away <= NEAR && !found.includes(b));
    return [...found, ...around.sort((a, b) => a.away - b.away).map(({ b }) => b)];
  }, [every, query, place]);
  // The list starts with the nearest too, and leaves out a whole country they aren't in until they ask for it.
  // Only their own location gives distances.
  const [allStreet, setAllStreet] = useState(false);
  const byPlace = useMemo(() => (me || query || !nearby.at || !user ? shown : sortBookcases(shown, nearby.at, lang)), [shown, me, query, nearby.at, user]);
  const noneNear = !!here && !query && byPlace[0]?.meters > FAR;
  // The open one is on top when the list is too long for it to be drawn yet.
  const rows = noneNear && !allStreet ? [] : byPlace.slice(0, limit);
  const listed = picked && !rows.some((b) => b.id === picked.id) ? [picked, ...rows] : rows;

  const pick = (next) => navigate(next ? `/bookcases/${next}` : "/bookcases", { replace: true });
  // The map goes to the place once they stop typing, or to the bookcases on the street they typed.
  const target = useMemo(() => place || (query.trim().length > 2 && shown.length ? { bounds: boundsOf(shown) } : null), [place, query, shown]);
  const spot = target && (target.bounds ? target.bounds.join() : `${target.lat},${target.lng}`);
  useEffect(() => {
    if (!target) return undefined;
    const wait = setTimeout(() => setGo({ ...target }), 350);
    return () => clearTimeout(wait);
  }, [spot]);
  const search = (text) => {
    setQuery(text);
    setLimit(STEP);
    if (id) pick(null);
  };

  const add = () => startAdding(user, () => { if (id) pick(null); setAdding(true); });
  // A bookcase as it is now, after someone added or changed it.
  const changed = (b) => {
    setAll((before) => {
      const others = before.filter((x) => x.id !== b.id);
      return b.gone ? others : [...others, b];
    });
    if (b.gone) pick(null);
  };
  const added = (b) => {
    setAdding(false);
    setQuery("");
    changed(b);
    pick(b.id);
  };
  const cityAt = (at) => { const near = at && sortBookcases(all, at, lang).find((b) => cityName(b, lang)); return near && near.meters < 3000 ? cityName(near, lang) : ""; };
  const find = async (place) => {
    const found = await findPlace(place);
    if (found) setGo(found);
    return !!found;
  };
  // A place Shelf doesn't know: the map can still find it, when they ask for that.
  const lookUp = async () => {
    setLookingUp(true);
    const found = await findPlace(query);
    if (found) setLooked({ ...found, query }); else setUnknown(query);
    setLookingUp(false);
  };
  const canLookUp = mapWorks && !!query.trim() && !place && unknown !== query;
  const submit = (e) => {
    e.preventDefault();
    document.activeElement?.blur(); // the keyboard covers the map
    if (canLookUp && !lookingUp && !titles.length && !shown.length) lookUp();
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

  // It opens around whoever has let the site use their location before, without asking anyone else.
  useEffect(() => {
    if (busy.current || params.get("add")) return;
    navigator.permissions?.query({ name: "geolocation" }).then(({ state: allowed }) => {
      if (allowed !== "granted") return;
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (!busy.current) setMe({ lat: coords.latitude, lng: coords.longitude });
      }, () => {}, { timeout: 15000, maximumAge: 600000 });
    }).catch(() => {});
  }, []);

  const showMap = mapWorks && state === "ready" && all.length > 0;
  // On a phone the map has the whole page, with the search on it and the list as a sheet to pull up
  // (Shimon, 30 December 2026: "more map real estate").
  const phone = useIsMobile();
  const over = phone && showMap && !adding;
  const full = phone && adding;
  const page = useRef(null);
  const [sheet, setSheet] = useState(id ? "middle" : "low");
  const low = (inApp ? 52 : 76);
  const cover = over ? { top: 60, bottom: sheet === "low" ? low : (page.current?.clientHeight || 450) * MIDDLE } : undefined;
  useEffect(() => { if (askArea || askHood) setSheet((was) => (was === "low" ? "middle" : was)); }, [askArea, askHood]);
  useEffect(() => { if (picked) setSheet("middle"); }, [picked]);

  const onScroll = ({ currentTarget: el }) => {
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 600 && limit < shown.length) setLimit((n) => n + STEP);
  };

  const searchBox = (
    <div className="space-y-2">
      <div className="flex gap-2">
        <form role="search" onSubmit={submit} className={cn("relative flex-1 min-w-0", over && "rounded-full shadow-md")}>
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input enterKeyHint="search" value={query} onChange={(e) => { search(e.target.value); setSheet(e.target.value ? "full" : "low"); }} onFocus={() => { if (query) setSheet("full"); }} onBlur={() => setSheet((was) => (was === "full" ? "middle" : was))} placeholder={user ? t("Book, city or street") : t("City or street")} aria-label={user ? t("Book, city or street") : t("City or street")} className={cn("ps-9 pe-9", over && "h-11 rounded-full bg-card border-transparent")} />
          {query && <button type="button" onClick={() => { search(""); setSheet("low"); }} aria-label={t("Clear search")} className="absolute end-0 top-0 h-full px-3 text-muted-foreground"><X className="w-4 h-4" /></button>}
        </form>
        <Button variant="outline" className={cn("gap-2 shrink-0", over ? "h-11 w-11 p-0 rounded-full bg-card border-transparent shadow-md" : "h-auto")} onClick={() => { setSheet("low"); findMe(); }} disabled={locating} aria-label={over ? t("Near me") : undefined}>
          <LocateFixed className={cn("w-4 h-4", over && "!w-5 !h-5", locating && "animate-pulse")} />{!over && t("Near me")}
        </Button>
      </div>
      {noLocation && <p role="status" className={cn("text-sm text-muted-foreground", over && "rounded-xl bg-card px-3 py-2 shadow-md")}>{t("We couldn't get your location. Search for your city or street instead.")}</p>}
    </div>
  );
  const about = <p className="text-sm text-muted-foreground">{t("Take a book, leave a book. Free for everyone.")}</p>;

  const list = (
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
          {place && showMap && (
            <button type="button" onClick={() => { setSheet("low"); setGo({ ...place }); }} className="w-full px-4 py-3 min-touch flex items-center gap-3 text-start border-b border-border hover:bg-card">
              <MapPin className="w-5 h-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium truncate" dir="auto">{place.name}</span>
                <span className="block text-sm text-muted-foreground truncate">{t("Show {place} on the map", { place: place.name })}</span>
              </span>
            </button>
          )}
          {titles.length > 0 && (
            <Link to={`/dashboard?tab=browse&q=${encodeURIComponent(query.trim())}`} className="px-4 py-3 min-touch flex items-center gap-3 border-b border-border hover:bg-card">
              <BookOpen className="w-5 h-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{tn(titles.length, "{count} book you can borrow", "{count} books you can borrow")}</span>
                <span className="block text-sm text-muted-foreground truncate">{titles.slice(0, 3).map((b, i) => <Fragment key={b.id}>{i > 0 && " · "}<bdi>{b.title}</bdi></Fragment>)}</span>
              </span>
              <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          )}
          {askArea && <NearMePrompt onSaved={loadHomes} onClose={() => { localStorage.setItem(NOT_NOW, "true"); setNoArea(true); }} className="mx-4 mt-4 max-w-none rounded-2xl border border-primary/20 bg-primary/5 p-4" />}
          {askHood && <NearMePrompt town={nearby.area} note={t("The map shows your neighborhood or town, never your home. No street needed.")} onSaved={loadHomes} onClose={() => { localStorage.setItem(NO_HOOD, "true"); setNoHood(true); }} className="mx-4 mt-4 max-w-none rounded-2xl border border-primary/20 bg-primary/5 p-4" />}
          {user && !askArea && nearby.share !== undefined && !query && <ShareNearby share={nearby.share} onChanged={loadHomes} className="m-4 mb-0" />}
          {known && (
            <>
              <Heading color="bg-primary">{t("From people you know")}</Heading>
              <KnownRow circle={known} onOpen={openHome} />
            </>
          )}
          {(homes.length > 0 || (here && user && !query)) && (
            <>
              <Heading color="bg-[#2f8f5b]">{here && !query ? t("At people's homes near you") : t("At people's homes")}</Heading>
              <ul>{(allHomes ? nearHomes : nearHomes.slice(0, FEW)).map((c) => <HomeRow key={c.id} circle={c} onOpen={openHome} />)}</ul>
              {here && !query && onlyMine && <p className="px-4 py-3 text-sm text-muted-foreground border-b border-border">{nearHomes.length ? t("Yours is the first shelf on the map near you.") : t("Nobody near you is lending from home yet. You can be the first!")}</p>}
              {allHomes && farHomes.length > 0 && <><Heading color="bg-[#2f8f5b]/40">{t("Farther away")}</Heading><ul>{farHomes.map((c) => <HomeRow key={c.id} circle={c} onOpen={openHome} />)}</ul></>}
              {(nearHomes.length > FEW || farHomes.length > 0) && !allHomes && <button type="button" onClick={() => setAllHomes(true)} className="px-4 py-3 text-sm font-medium text-primary hover:underline">{t("Show all")}</button>}
            </>
          )}
          {shown.length > 0 && (known || homes.length > 0) && <Heading color="bg-[#e3a33b]">{t("On the street")}</Heading>}
          {(canLookUp || unknown === query) && !!query.trim() && (shown.length > 0 || homes.length > 0 || titles.length > 0) && (
            <button type="button" onClick={lookUp} disabled={lookingUp || !canLookUp} className="w-full px-4 py-3 min-touch flex items-center gap-3 text-start border-b border-border hover:bg-card">
              <MapPin className="w-5 h-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{canLookUp ? t("Show {place} on the map", { place: query.trim() }) : t("We couldn't find that place.")}</span>
            </button>
          )}
          {!shown.length && !homes.length && !titles.length && (
            <div className="py-10 px-4 text-center space-y-4">
              <p className="text-muted-foreground">{t("No street bookcase found there.")}</p>
              {canLookUp && <Button variant="outline" className="gap-2 max-w-full" onClick={lookUp} disabled={lookingUp}><MapPin className="w-4 h-4 shrink-0" /><span className="truncate">{t("Show {place} on the map", { place: query.trim() })}</span></Button>}
              {unknown === query && query && <p className="text-sm text-muted-foreground">{t("We couldn't find that place.")}</p>}
            </div>
          )}
          {noneNear && <p className="px-4 py-3 text-sm text-muted-foreground border-b border-border">{t("There are no bookshelves near you on the map yet. Add the first one!")}</p>}
          {noneNear && !allStreet && <button type="button" onClick={() => setAllStreet(true)} className="px-4 py-3 text-sm font-medium text-primary hover:underline">{t("Show all")}</button>}
          <ul>
            {listed.map((b) => <Row key={b.id} bookcase={b} distances={!!me} open={b.id === picked?.id} onToggle={() => pick(b.id === picked?.id ? null : b.id)} onChanged={changed} />)}
          </ul>
          <div className="p-4 space-y-3 text-sm text-muted-foreground safe-bottom">
            {!inApp && <p>{rich("Have books at home too? <0>Lend them to friends with Shelf</0>.", {}, [<Link to="/" className="text-primary font-medium hover:underline" />])}</p>}
            <p className="text-xs">
              {rich("Part of the list comes from <0>OpenStreetMap contributors</0>, a free map anyone can edit.", {}, [
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline" />,
              ])}
            </p>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className={cn("bg-background flex flex-col", inApp ? "h-[calc(100svh-64px-env(safe-area-inset-bottom)-env(safe-area-inset-top))] md:h-[calc(100svh-48px)]" : "h-[100svh]")}>
      {inApp ? <PhoneHeader /> : <LandingHeader wide />}
      {inApp && (
        <BrowseHeader side="shelves" className="w-full max-w-[1400px] mx-auto px-4 lg:px-8 pt-3 md:pt-6 pb-3 md:pb-4"
          title={<div className="hidden md:flex items-baseline gap-3"><h1 className="font-fraunces text-2xl font-medium">{t("Shelves near you")}</h1><p className="text-sm text-muted-foreground">{t("Borrow from readers near you, or take a book from a street bookcase.")}</p></div>} />
      )}
      <div className={cn("flex-1 min-h-0 flex flex-col", inApp && "w-full max-w-[1400px] mx-auto md:px-4 lg:px-8 md:pb-6")}>
      <main ref={page} role={full ? "dialog" : undefined} aria-modal={full || undefined} aria-label={full ? t("Add a bookshelf") : undefined} className={cn("flex-1 min-h-0 flex flex-col border-t border-border", full ? "fixed inset-0 z-50 bg-background border-0 animate-in slide-in-from-bottom duration-300 motion-reduce:animate-none" : "relative", over && "overflow-clip", showMap && "md:flex-row-reverse", inApp && "md:border md:rounded-2xl md:overflow-hidden md:bg-card")}>
        {showMap && (
          <BookcaseMap
            shown={every} picked={picked} me={me} go={go} adding={adding} homes={circles} cover={cover} onView={setView}
            onHome={openHome} onPick={(next) => { if (!adding) pick(next); }} onEmpty={() => setSheet("low")} onFail={() => { setMapWorks(false); setView(null); }}
            className={cn("max-md:[&_.mapboxgl-ctrl-top-right]:hidden", full || over ? "absolute inset-0 [&_.mapboxgl-ctrl-bottom-left]:bottom-[var(--low)] [&_.mapboxgl-ctrl-bottom-right]:bottom-[var(--low)]" : "h-[55%] shrink-0 md:h-auto md:shrink md:flex-1")} style={{ "--low": `${full ? 156 : low}px` }}
          >
            {!adding && (
              <Button onClick={add} dir="auto" style={over ? { bottom: low + 8 } : undefined} className="absolute right-12 h-9 px-3.5 gap-1.5 rounded-full shadow-md md:bottom-9 md:right-3 md:h-14 md:px-5 md:gap-2 md:text-base md:shadow-lg">
                <Plus className="md:!w-6 md:!h-6" />{t("Add a bookshelf")}
              </Button>
            )}
            {user && !adding && !over && (
              <ul dir="auto" className="absolute top-3 left-3 rounded-xl bg-card/95 px-3 py-2 space-y-1 text-xs font-medium shadow-md">
                <li className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#2f8f5b]/40 border border-[#2f8f5b]" />{t("At home: ask to borrow")}</li>
                <li className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-[#e3a33b]" />{t("On the street: free to take")}</li>
              </ul>
            )}
          </BookcaseMap>
        )}
        {over ? <>
          <div className="absolute inset-x-0 top-0 z-20 p-3 pointer-events-none [&>*]:pointer-events-auto">{searchBox}</div>
          <MapSheet at={sheet} onMove={setSheet} low={low} top={inApp ? (
            <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm font-medium">
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-[#2f8f5b]" />{t("At people's homes")}</span>
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-[#e3a33b]" />{t("On the street")}</span>
            </span>
          ) : <><h1 className="text-lg font-semibold leading-tight">{t("Street bookcases")}</h1><span className="block text-sm text-muted-foreground">{t("Take a book, leave a book. Free for everyone.")}</span></>}>{list}</MapSheet>
        </> : <section className={cn("flex-1 min-h-0 flex flex-col", showMap ? "md:flex-none md:w-[340px] lg:w-[380px] md:border-e border-border" : "w-full max-w-2xl mx-auto")}>
          {adding ? <AddBookshelf full={full} cityAt={cityAt} view={showMap ? view || { zoom: 0 } : null} onGo={setGo} onFind={find} onClose={() => setAdding(false)} onAdded={added} /> : <>
          <div className="px-4 py-3 md:p-4 border-b border-border space-y-3">
            {!inApp && <div><h1 className="text-xl md:text-2xl font-semibold">{t("Street bookcases")}</h1>{about}</div>}
            {searchBox}
            {!showMap && state === "ready" && <Button onClick={add} className="gap-1.5"><Plus className="w-4 h-4" />{t("Add a bookshelf")}</Button>}
          </div>

          {list}
          </>}
        </section>}
      </main>
      </div>
      {opened && <NeighborhoodShelf circle={opened.circle} from={opened.from} previous={homes[at - 1]} next={at < 0 ? null : homes[at + 1]} onGo={(circle) => setOpened({ circle })} onClose={() => setOpened(null)} />}
    </div>
  );
}
