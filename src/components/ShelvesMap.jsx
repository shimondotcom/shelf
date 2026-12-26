import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { groupPins, startingPlaces } from "@/lib/shelvesMap";
import { lang, t } from "@/i18n";

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
export const hasMap = !!TOKEN;

// Shelves are at the centre of a neighborhood or town, so there's no point in going closer.
const MAX_ZOOM = 14;
const lngLat = (p) => [p.lng, p.lat];
const light = (theme) => (theme === "dark" ? "night" : "day");

function boundsOf(places) {
  const lngs = places.map((p) => p.lng);
  const lats = places.map((p) => p.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

// Keeps an English town and a Hebrew count each in its own reading direction.
const apart = (text) => `\u2068${text}\u2069`;

function pinElement(pin, selected, onClick) {
  const el = document.createElement("button");
  el.type = "button";
  const on = pin.shelves.some((s) => s.id === selected);
  el.className = cn(
    "flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full",
    on && "z-10",
  );
  const label = document.createElement("span");
  label.className = cn(
    "max-w-56 truncate rounded-full border px-3 py-1.5 text-xs font-semibold shadow-md",
    on ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border",
  );
  const [first] = pin.shelves;
  const several = t("{count} shelves", { count: pin.shelves.length });
  // Friends who gave only a town are all at its centre, so the label names the town: they aren't
  // in one spot.
  if (pin.shelves.length === 1) label.textContent = `${first.ownerName} · ${first.books.length}`;
  else label.textContent = pin.together && first.area ? `${apart(first.area)} · ${apart(several)}` : several;
  label.dir = "auto";
  const stem = document.createElement("span");
  stem.className = cn("h-2 w-0.5", on ? "bg-primary" : "bg-foreground/50");
  el.append(label, stem);
  el.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
  return el;
}

function youElement() {
  const el = document.createElement("div");
  el.className = "h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-md";
  el.title = t("You");
  return el;
}

// Friends' shelves on a Mapbox map, each at the centre of its neighborhood or town.
// `shelves` are those with a place; `onPick` gets the id of the one tapped.
export default function ShelvesMap({ shelves, me, selected, onPick, className }) {
  const box = useRef(null);
  const [map, setMap] = useState(null);
  const [failed, setFailed] = useState(false);
  const { resolvedTheme } = useTheme();
  const latest = useRef({});
  latest.current = { shelves, selected, onPick, theme: resolvedTheme };
  const drawPins = useRef(() => {});
  const Marker = useRef(null);

  useEffect(() => {
    let current = true;
    let created = null;
    (async () => {
      try {
        // Only downloaded when someone opens the map: it's bigger than the rest of the site.
        const [{ default: mapboxgl }] = await Promise.all([import("mapbox-gl"), import("mapbox-gl/dist/mapbox-gl.css")]);
        if (!current) return;
        if (!mapboxgl.supported()) throw new Error("This browser can't draw the map");
        created = new mapboxgl.Map({
          accessToken: TOKEN,
          container: box.current,
          style: "mapbox://styles/mapbox/standard",
          config: {
            basemap: {
              theme: "faded",
              lightPreset: light(latest.current.theme),
              show3dObjects: false,
              showPointOfInterestLabels: false,
              showTransitLabels: false,
            },
          },
          language: lang === "zh" ? "zh-Hans" : lang,
          bounds: boundsOf(startingPlaces(shelves, me)),
          fitBoundsOptions: { padding: 70, maxZoom: 12 },
          maxZoom: MAX_ZOOM,
          dragRotate: false,
          pitchWithRotate: false,
        });
        created.touchZoomRotate.disableRotation();
        created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
        // A token that isn't accepted, or no map at all: the shelves below still work.
        created.on("error", ({ error }) => {
          console.error("Map error", error);
          if (current && [401, 403].includes(error?.status)) setFailed(true);
        });

        let markers = [];
        drawPins.current = () => {
          markers.forEach((m) => m.remove());
          const now = latest.current;
          const pins = groupPins(now.shelves, (p) => created.project(lngLat(p)));
          markers = pins.map((pin) => new mapboxgl.Marker({
            anchor: "bottom",
            element: pinElement(pin, now.selected, () => {
              if (!pin.together && created.getZoom() < MAX_ZOOM - 0.1) {
                created.fitBounds(boundsOf(pin.shelves), { padding: 90, maxZoom: MAX_ZOOM });
                return;
              }
              // Several shelves in one place: each tap goes to the next.
              const i = pin.shelves.findIndex((s) => s.id === latest.current.selected);
              latest.current.onPick(pin.shelves[(i + 1) % pin.shelves.length].id);
            }),
          }).setLngLat(lngLat(pin)).addTo(created));
        };
        created.on("zoomend", () => drawPins.current());
        Marker.current = mapboxgl.Marker;
        setMap(created);
      } catch (e) {
        console.error("Failed to load the map", e);
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
      drawPins.current = () => {};
      created?.remove();
    };
  }, []);

  useEffect(() => { if (map) drawPins.current(); }, [map, shelves, selected]);

  // Where I am, which changes when I say so beside the map.
  useEffect(() => {
    if (!map || !me) return;
    const you = new Marker.current({ element: youElement() }).setLngLat(lngLat(me)).addTo(map);
    return () => you.remove();
  }, [map, me?.lat, me?.lng]);

  // Follow the shelf being looked at, but not before someone has moved to one.
  const first = useRef(selected);
  useEffect(() => {
    if (!map || selected === first.current) return;
    first.current = null;
    const shelf = latest.current.shelves.find((s) => s.id === selected);
    if (!shelf) return;
    if (map.getBounds().contains(lngLat(shelf))) map.easeTo({ center: lngLat(shelf) });
    else map.flyTo({ center: lngLat(shelf), zoom: Math.min(Math.max(map.getZoom(), 10), 12) });
  }, [map, selected]);

  useEffect(() => {
    if (!map) return;
    const apply = () => map.setConfigProperty("basemap", "lightPreset", light(resolvedTheme));
    if (map.isStyleLoaded()) apply();
    else map.once("style.load", apply);
  }, [map, resolvedTheme]);

  if (failed) return null;
  return (
    <div
      role="region"
      aria-label={t("Map of your friends' shelves")}
      dir="ltr"
      className={cn("overflow-hidden rounded-2xl border border-border bg-accent", className)}
    >
      <div ref={box} className="h-full w-full" />
    </div>
  );
}
