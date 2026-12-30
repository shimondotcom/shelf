import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { boundsOf } from "@/lib/bookcases";
import { circleLabel, circleTitle } from "@/lib/nearby";
import { lang, t, tn } from "@/i18n";

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
export const hasMap = !!TOKEN;

const MARIGOLD = "#e3a33b";
const CLAY = "#b4502f";
const HOME = "#2f8f5b";
const light = (theme) => (theme === "dark" ? "night" : "day");
const geojson = (rows) => ({
  type: "FeatureCollection",
  features: rows.map((r) => ({ type: "Feature", properties: { id: r.id }, geometry: { type: "Point", coordinates: [r.lng, r.lat] } })),
});

// Shelves at people's homes (functions/shared/nearby.ts): the line around the neighborhood, or where
// there's none, a real circle on the ground. The line is dashed, and in the middle is
// only how many books there are in all of it, without a pin or a dot: that looked like the exact spot of
// someone's home (Shimon, 30 December 2026).
const ring = ({ lat, lng, radius, line }) => line || Array.from({ length: 65 }, (_, i) => {
  const angle = (i / 64) * 2 * Math.PI;
  return [lng + (radius * Math.sin(angle)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (radius * Math.cos(angle)) / 110540];
});
const areas = (circles) => ({
  type: "FeatureCollection",
  features: circles.map((c) => ({ type: "Feature", properties: { id: c.id }, geometry: { type: "Polygon", coordinates: [ring(c)] } })),
});
// Where its number goes: the point inside that is farthest from the line, because the middle of a bent
// neighborhood can be outside it.
function middleOf(c) {
  if (!c.line) return [c.lng, c.lat];
  const wide = Math.cos((c.line[0][1] * Math.PI) / 180);
  const line = c.line.map(([x, y]) => [x * wide, y]);
  const [[left, bottom], [right, top]] = [Math.min, Math.max].map((f) => [0, 1].map((i) => f(...line.map((p) => p[i]))));
  let best = null;
  for (let i = 1; i < 24; i++) {
    for (let j = 1; j < 24; j++) {
      const [x, y] = [left + ((right - left) * i) / 24, bottom + ((top - bottom) * j) / 24];
      let inside = false;
      let room = Infinity;
      line.slice(1).forEach(([bx, by], k) => {
        const [ax, ay] = line[k];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        const along = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
        room = Math.min(room, Math.hypot(x - ax - along * (bx - ax), y - ay - along * (by - ay)));
      });
      if (inside && (!best || room > best.room)) best = { room, at: [x / wide, y] };
    }
  }
  return best?.at || [c.lng, c.lat];
}

// What the map opens on: Israel for people there, now that anyone can add a bookshelf elsewhere.
const inIsrael = (b) => b.lat > 29.4 && b.lat < 33.4 && b.lng > 34.2 && b.lng < 35.9;
function opening(places) {
  const near = /Jerusalem|Tel_Aviv/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? places.filter(inIsrael) : [];
  return boundsOf(near.length ? near : places);
}

// A small open book for the pins.
const BOOK = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>')}`;

function addBooks(map) {
  const image = new Image(48, 48);
  image.onload = () => {
    if (!map.getSource("bookcases")) return;
    map.addImage("book", image, { pixelRatio: 3 });
    const book = { type: "symbol", layout: { "icon-image": "book", "icon-allow-overlap": true }, paint: { "icon-emissive-strength": 1 } };
    map.addLayer({ id: "books", source: "bookcases", filter: ["!", ["has", "point_count"]], ...book });
    map.addLayer({ id: "picked-book", source: "picked", ...book });
  };
  map.once("remove", () => { image.onload = null; });
  image.src = BOOK;
}

// Without a slot they're above everything on the map, names included.
function addLayers(map, rows) {
  map.addSource("homes", { type: "geojson", data: areas([]) });
  map.addLayer({ id: "homes", type: "fill", source: "homes", paint: { "fill-color": HOME, "fill-opacity": 0.14, "fill-emissive-strength": 1 } });
  map.addLayer({ id: "home-edges", type: "line", source: "homes", paint: { "line-color": HOME, "line-opacity": 0.9, "line-width": 2.5, "line-dasharray": [2, 1.6], "line-emissive-strength": 1 } });
  map.addSource("bookcases", { type: "geojson", data: geojson(rows), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
  // Emissive, or the pins go dark with the rest of the map at night.
  map.addLayer({
    id: "clusters", type: "circle", source: "bookcases", filter: ["has", "point_count"],
    paint: { "circle-color": MARIGOLD, "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26], "circle-stroke-width": 2, "circle-stroke-color": "#fff", "circle-emissive-strength": 1 },
  });
  map.addLayer({
    id: "counts", type: "symbol", source: "bookcases", filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 13, "text-allow-overlap": true },
    paint: { "text-color": "#3a2606", "text-emissive-strength": 1 },
  });
  map.addLayer({
    id: "points", type: "circle", source: "bookcases", filter: ["!", ["has", "point_count"]],
    paint: { "circle-color": MARIGOLD, "circle-radius": 13, "circle-stroke-width": 2.5, "circle-stroke-color": "#fff", "circle-emissive-strength": 1 },
  });
  map.addSource("picked", { type: "geojson", data: geojson([]) });
  map.addLayer({
    id: "picked", type: "circle", source: "picked",
    paint: { "circle-color": CLAY, "circle-radius": 17, "circle-stroke-width": 3, "circle-stroke-color": "#fff", "circle-emissive-strength": 1 },
  });
}

function youElement() {
  const el = document.createElement("div");
  el.className = "h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-md";
  el.title = t("You");
  return el;
}

// The books of everyone who shares in the area, added up (Shimon, 30 December 2026). It's a button
// rather than drawn by the map, so it's in the page's font and languages. Zoomed out it's only the number.
function homeElement(circle, onOpen) {
  const el = document.createElement("div");
  const button = document.createElement("button");
  button.type = "button";
  button.dir = "auto";
  button.className = "home-pin";
  const books = tn(circle.books, "{count} book", "{count} books");
  button.setAttribute("aria-label", [circleTitle(circle), circleLabel(circle), books].join(", "));
  for (const text of [circle.books, books]) {
    const line = document.createElement("span");
    line.textContent = text;
    button.append(line);
  }
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    const { left, top, width, height } = button.getBoundingClientRect();
    onOpen(circle, { x: left + width / 2, y: top + height / 2 });
  });
  el.append(button);
  return el;
}

// A place anywhere in the world, looked up only when someone asks for it. { name, lat, lng, zoom } or null.
export async function findPlace(query) {
  try {
    const params = new URLSearchParams({ q: query, limit: "1", language: lang, access_token: TOKEN });
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`);
    const [found] = res.ok ? (await res.json()).features : [];
    if (!found) return null;
    const { name, coordinates: { latitude, longitude }, feature_type } = found.properties;
    const zoom = { country: 4, region: 7, district: 10, place: 12, locality: 13, postcode: 13, neighborhood: 14 }[feature_type] || 17;
    return { name: name || query, lat: latitude, lng: longitude, zoom };
  } catch (e) {
    console.error("Failed to look up the place", e);
    return null;
  }
}

const FAR = 50000; // metres: nobody's bookcase nearby
const OPEN = { top: 0, bottom: 0 };
// Kept clear of what lies over the map on a phone, the search box and the list.
const inside = ({ top, bottom }, room) => ({ top: top + room, bottom: bottom + room, left: room, right: room });
const middle = ({ top, bottom }) => [0, (top - bottom) / 2];

// Street bookcases on a Mapbox map. `shown` are all of them, also during a search: only the list gets
// shorter, or the map would look empty. `picked` is the open one, `me` where the person is, when they
// said so. `onPick` gets the id of the one tapped. `go` is a place to show, { lat, lng, zoom } or { bounds }. `adding` puts a pin in the middle, and `onView` hears what's
// under it: { lat, lng, zoom }. `homes` are the circles of shelves at people's homes, for someone signed in;
// `onHome` gets the one tapped and where in the window, and
// `onEmpty` hears of a tap on nothing. `cover` is how much of the top and bottom something lies over, { top, bottom }.
export default function BookcaseMap({ shown, picked, me, go, adding, homes, cover = OPEN, onPick, onHome, onEmpty, onView, onFail, className, style, children }) {
  const box = useRef(null);
  const [map, setMap] = useState(null);
  const Marker = useRef(null);
  const { resolvedTheme } = useTheme();
  const latest = useRef({});
  latest.current = { homes, cover, onPick, onHome, onEmpty, onView, onFail, theme: resolvedTheme };

  useEffect(() => {
    let current = true;
    let created = null;
    const fail = () => { if (current) latest.current.onFail(); };
    (async () => {
      try {
        // Only downloaded here: it's bigger than the rest of the site.
        const [{ default: mapboxgl }] = await Promise.all([import("mapbox-gl"), import("mapbox-gl/dist/mapbox-gl.css")]);
        if (!current) return;
        if (!mapboxgl.supported()) throw new Error("This browser can't draw the map");
        created = new mapboxgl.Map({
          accessToken: TOKEN,
          container: box.current,
          style: "mapbox://styles/mapbox/standard",
          config: { basemap: { theme: "faded", lightPreset: light(latest.current.theme), show3dObjects: false } },
          language: lang === "zh" ? "zh-Hans" : lang,
          ...(picked ? { center: [picked.lng, picked.lat], zoom: 15 } : { bounds: opening(shown), fitBoundsOptions: { padding: inside(latest.current.cover, 32) } }),
          maxZoom: 18,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
        });
        created.touchZoomRotate.disableRotation();
        created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
        // Mapbox and OpenStreetMap require their credits and logo on the map, so they're only small and faint
        // (index.css; Shimon, 30 December 2026, wanted them gone).
        created.addControl(new mapboxgl.AttributionControl({ compact: true }));
        // A token that isn't accepted: the list still works.
        created.on("error", ({ error }) => {
          console.error("Map error", error);
          if ([401, 403].includes(error?.status)) fail();
        });
        created.on("load", () => {
          if (!current) return;
          addLayers(created, []);
          addBooks(created);
          created.on("click", (e) => {
            const [hit] = created.queryRenderedFeatures(
              [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ["points", "clusters"] });
            if (!hit) {
              const [area] = created.queryRenderedFeatures(e.point, { layers: ["homes"] });
              const home = area && latest.current.homes.find((c) => c.id === area.properties.id);
              if (home) latest.current.onHome(home, { x: e.originalEvent.clientX, y: e.originalEvent.clientY });
              else latest.current.onEmpty?.();
              return;
            }
            const center = hit.geometry.coordinates;
            if (hit.properties.id) { latest.current.onPick(hit.properties.id); return; }
            created.getSource("bookcases").getClusterExpansionZoom(hit.properties.cluster_id, (err, zoom) => {
              if (!err) created.easeTo({ center, zoom: zoom + 0.3 });
            });
          });
          for (const layer of ["points", "clusters", "homes"]) {
            created.on("mouseenter", layer, () => { created.getCanvas().style.cursor = "pointer"; });
            created.on("mouseleave", layer, () => { created.getCanvas().style.cursor = ""; });
          }
          const view = () => {
            const { lat, lng } = created.getCenter();
            latest.current.onView({ lat, lng, zoom: created.getZoom() });
            box.current?.classList.toggle("home-pins-far", created.getZoom() < 10.5);
          };
          created.on("moveend", view);
          view();
          Marker.current = mapboxgl.Marker;
          setMap(created);
        });
      } catch (e) {
        console.error("Failed to load the map", e);
        fail();
      }
    })();
    return () => {
      current = false;
      created?.remove();
    };
  }, []);

  // Adding a bookshelf on a phone gives the map the whole screen.
  useEffect(() => {
    if (!map) return undefined;
    const sizes = new ResizeObserver(() => map.resize());
    sizes.observe(box.current);
    return () => sizes.disconnect();
  }, [map]);

  useEffect(() => { map?.getSource("bookcases").setData(geojson(shown)); }, [map, shown]);

  useEffect(() => {
    if (!map || !go) return;
    if (go.bounds) map.fitBounds(go.bounds, { padding: inside(cover, 32), maxZoom: 14 });
    else map.easeTo({ center: [go.lng, go.lat], zoom: go.zoom, offset: middle(cover) });
  }, [map, go]);

  useEffect(() => {
    if (!map) return;
    map.getSource("homes").setData(areas(homes));
    const pins = homes.map((c) => new Marker.current({ element: homeElement(c, (...tapped) => latest.current.onHome(...tapped)) }).setLngLat(middleOf(c)).addTo(map));
    return () => pins.forEach((pin) => pin.remove());
  }, [map, homes]);

  useEffect(() => {
    if (!map) return;
    map.getSource("picked").setData(geojson(picked ? [picked] : []));
    if (picked) map.easeTo({ center: [picked.lng, picked.lat], zoom: Math.max(map.getZoom(), 15), offset: middle(cover) });
  }, [map, picked]);

  // Around the person, wide enough to have the nearest few bookcases in it.
  useEffect(() => {
    if (!map || !me) return;
    const you = new Marker.current({ element: youElement() }).setLngLat([me.lng, me.lat]).addTo(map);
    const near = shown.slice(0, 4).filter((b) => b.meters < FAR);
    if (near.length) map.fitBounds(boundsOf([me, ...near]), { padding: inside(cover, 44), maxZoom: 15 });
    else map.easeTo({ center: [me.lng, me.lat], zoom: 12, offset: middle(cover) });
    return () => you.remove();
  }, [map, me]);

  useEffect(() => {
    if (map) map.setConfigProperty("basemap", "lightPreset", light(resolvedTheme));
  }, [map, resolvedTheme]);

  return (
    <div role="region" aria-label={homes.length ? t("Map of shelves") : t("Map of street bookcases")} dir="ltr" style={style} className={cn("relative overflow-hidden bg-accent", className)}>
      <div ref={box} className="h-full w-full" />
      {adding && <MapPin aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full w-11 h-11 fill-marigold text-white drop-shadow-lg pointer-events-none" strokeWidth={1.5} />}
      {children}
    </div>
  );
}
