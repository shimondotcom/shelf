import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { lang, t } from "@/i18n";

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
export const hasMap = !!TOKEN;

const GREEN = "#1f4c38";
const MARIGOLD = "#e3a33b";
const light = (theme) => (theme === "dark" ? "night" : "day");
const geojson = (rows) => ({
  type: "FeatureCollection",
  features: rows.map((r) => ({ type: "Feature", properties: { id: r.id }, geometry: { type: "Point", coordinates: [r.lng, r.lat] } })),
});

function boundsOf(places) {
  const lngs = places.map((p) => p.lng);
  const lats = places.map((p) => p.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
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
  map.addSource("bookcases", { type: "geojson", data: geojson(rows), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
  // Emissive, or the pins go dark with the rest of the map at night.
  map.addLayer({
    id: "clusters", type: "circle", source: "bookcases", filter: ["has", "point_count"],
    paint: { "circle-color": GREEN, "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26], "circle-stroke-width": 2, "circle-stroke-color": "#fff", "circle-emissive-strength": 1 },
  });
  map.addLayer({
    id: "counts", type: "symbol", source: "bookcases", filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 13, "text-allow-overlap": true },
    paint: { "text-color": "#fff", "text-emissive-strength": 1 },
  });
  map.addLayer({
    id: "points", type: "circle", source: "bookcases", filter: ["!", ["has", "point_count"]],
    paint: { "circle-color": GREEN, "circle-radius": 13, "circle-stroke-width": 2.5, "circle-stroke-color": "#fff", "circle-emissive-strength": 1 },
  });
  map.addSource("picked", { type: "geojson", data: geojson([]) });
  map.addLayer({
    id: "picked", type: "circle", source: "picked",
    paint: { "circle-color": MARIGOLD, "circle-radius": 17, "circle-stroke-width": 3, "circle-stroke-color": "#fff", "circle-emissive-strength": 1 },
  });
}

function youElement() {
  const el = document.createElement("div");
  el.className = "h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-md";
  el.title = t("You");
  return el;
}

// A place anywhere in the world, looked up only when someone asks for it. { lat, lng, zoom } or null.
export async function findPlace(query) {
  try {
    const params = new URLSearchParams({ q: query, limit: "1", language: lang, access_token: TOKEN });
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`);
    const [found] = res.ok ? (await res.json()).features : [];
    if (!found) return null;
    const { coordinates: { latitude, longitude }, feature_type } = found.properties;
    const zoom = { country: 4, region: 7, district: 10, place: 12, locality: 13, postcode: 13, neighborhood: 14 }[feature_type] || 17;
    return { lat: latitude, lng: longitude, zoom };
  } catch (e) {
    console.error("Failed to look up the place", e);
    return null;
  }
}

const FAR = 50000; // metres: nobody's bookcase nearby

// Street bookcases on a Mapbox map. `shown` are those that fit the search, `picked` the open one,
// `me` where the person is, when they said so. `onPick` gets the id of the one tapped. `go` is a
// place to show, { lat, lng, zoom }. `adding` puts a pin in the middle, and `onView` hears what's
// under it: { lat, lng, zoom }.
export default function BookcaseMap({ shown, picked, me, go, adding, onPick, onView, onFail, className, children }) {
  const box = useRef(null);
  const [map, setMap] = useState(null);
  const Marker = useRef(null);
  const { resolvedTheme } = useTheme();
  const latest = useRef({});
  latest.current = { onPick, onView, onFail, theme: resolvedTheme };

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
          ...(picked ? { center: [picked.lng, picked.lat], zoom: 15 } : { bounds: opening(shown), fitBoundsOptions: { padding: 40 } }),
          maxZoom: 18,
          dragRotate: false,
          pitchWithRotate: false,
        });
        created.touchZoomRotate.disableRotation();
        created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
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
            if (!hit) return;
            const center = hit.geometry.coordinates;
            if (hit.properties.id) { latest.current.onPick(hit.properties.id); return; }
            created.getSource("bookcases").getClusterExpansionZoom(hit.properties.cluster_id, (err, zoom) => {
              if (!err) created.easeTo({ center, zoom: zoom + 0.3 });
            });
          });
          for (const layer of ["points", "clusters"]) {
            created.on("mouseenter", layer, () => { created.getCanvas().style.cursor = "pointer"; });
            created.on("mouseleave", layer, () => { created.getCanvas().style.cursor = ""; });
          }
          const view = () => {
            const { lat, lng } = created.getCenter();
            latest.current.onView({ lat, lng, zoom: created.getZoom() });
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

  // What the search found, brought into view. Not the first time: the map opened on it.
  const opened = useRef(false);
  const went = useRef(null);
  useEffect(() => {
    if (!map) return;
    map.getSource("bookcases").setData(geojson(shown));
    if (go && go !== went.current) map.easeTo({ center: [go.lng, go.lat], zoom: go.zoom });
    else if (opened.current && shown.length && !me && !adding) map.fitBounds(boundsOf(shown), { padding: 50, maxZoom: 15 });
    went.current = go;
    opened.current = true;
  }, [map, shown, go]);

  useEffect(() => {
    if (!map) return;
    map.getSource("picked").setData(geojson(picked ? [picked] : []));
    if (picked) map.easeTo({ center: [picked.lng, picked.lat], zoom: Math.max(map.getZoom(), 15) });
  }, [map, picked]);

  // Around the person, wide enough to have the nearest few bookcases in it.
  useEffect(() => {
    if (!map || !me) return;
    const you = new Marker.current({ element: youElement() }).setLngLat([me.lng, me.lat]).addTo(map);
    const near = shown.slice(0, 4).filter((b) => b.meters < FAR);
    if (near.length) map.fitBounds(boundsOf([me, ...near]), { padding: 60, maxZoom: 15 });
    else map.easeTo({ center: [me.lng, me.lat], zoom: 12 });
    return () => you.remove();
  }, [map, me]);

  useEffect(() => {
    if (map) map.setConfigProperty("basemap", "lightPreset", light(resolvedTheme));
  }, [map, resolvedTheme]);

  return (
    <div role="region" aria-label={t("Map of street bookcases")} dir="ltr" className={cn("relative overflow-hidden bg-accent", className)}>
      <div ref={box} className="h-full w-full" />
      {adding && <MapPin aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full w-11 h-11 fill-marigold text-white drop-shadow-lg pointer-events-none" strokeWidth={1.5} />}
      {children}
    </div>
  );
}
