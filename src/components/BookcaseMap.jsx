import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { lang, t } from "@/i18n";

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;
export const hasMap = !!TOKEN;

const GREEN = "#1f4c38";
const MARIGOLD = "#e3a33b";
// Mapbox's newer Standard style needs map data our token isn't given (403), so not that one.
const styleFor = (theme) => `mapbox://styles/mapbox/${theme === "dark" ? "dark" : "light"}-v11`;
// Names in the language of the site. Mapbox has none in Hebrew or Hindi: the local name is the Hebrew one.
const NAME = { he: ["name"], hi: ["name_en", "name"], zh: ["name_zh-Hans", "name_en", "name"] }[lang] || [`name_${lang}`, "name_en", "name"];
const geojson = (rows) => ({
  type: "FeatureCollection",
  features: rows.map((r) => ({ type: "Feature", properties: { id: r.id }, geometry: { type: "Point", coordinates: [r.lng, r.lat] } })),
});

function boundsOf(places) {
  const lngs = places.map((p) => p.lng);
  const lats = places.map((p) => p.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

// Shelf's own colours and language on Mapbox's plain map.
function dress(map, theme) {
  const colors = theme === "dark"
    ? { land: "#141a17", landuse: "#1b2a22", "national-park": "#1b2a22", water: "#1d3038" }
    : { land: "#f7f3ea", landuse: "#dfeadb", "national-park": "#dfeadb", water: "#c3dbe2" };
  for (const { id, type, source, layout } of map.getStyle().layers) {
    if (colors[id]) map.setPaintProperty(id, `${type}-color`, colors[id]);
    if (type === "symbol" && source === "composite" && JSON.stringify(layout?.["text-field"] || "").includes("name")) {
      map.setLayoutProperty(id, "text-field", ["coalesce", ...NAME.map((key) => ["get", key])]);
    }
  }
}

// Again after every change of style, which drops everything added to the map.
function addLayers(map, rows) {
  map.addSource("bookcases", { type: "geojson", data: geojson(rows), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
  map.addLayer({
    id: "clusters", type: "circle", source: "bookcases", filter: ["has", "point_count"],
    paint: { "circle-color": GREEN, "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26], "circle-stroke-width": 2, "circle-stroke-color": "#fff" },
  });
  map.addLayer({
    id: "counts", type: "symbol", source: "bookcases", filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["DIN Pro Bold", "Arial Unicode MS Bold"], "text-size": 13, "text-allow-overlap": true },
    paint: { "text-color": "#fff" },
  });
  map.addLayer({
    id: "points", type: "circle", source: "bookcases", filter: ["!", ["has", "point_count"]],
    paint: { "circle-color": GREEN, "circle-radius": 9, "circle-stroke-width": 2.5, "circle-stroke-color": "#fff" },
  });
  map.addSource("picked", { type: "geojson", data: geojson([]) });
  map.addLayer({
    id: "picked", type: "circle", source: "picked",
    paint: { "circle-color": MARIGOLD, "circle-radius": 13, "circle-stroke-width": 3, "circle-stroke-color": "#fff" },
  });
}

function youElement() {
  const el = document.createElement("div");
  el.className = "h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-md";
  el.title = t("You");
  return el;
}

// Street bookcases on a Mapbox map. `shown` are those that fit the search, `picked` the open one,
// `me` where the person is, when they said so. `onPick` gets the id of the one tapped.
export default function BookcaseMap({ shown, picked, me, onPick, onFail, className }) {
  const box = useRef(null);
  const [map, setMap] = useState(null);
  const [drawn, setDrawn] = useState(0); // how many times a style has loaded
  const Marker = useRef(null);
  const { resolvedTheme } = useTheme();
  const style = useRef(null);
  const latest = useRef({});
  latest.current = { onPick, onFail, theme: resolvedTheme };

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
          style: styleFor(latest.current.theme),
          ...(picked ? { center: [picked.lng, picked.lat], zoom: 15 } : { bounds: boundsOf(shown), fitBoundsOptions: { padding: 40 } }),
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
        style.current = styleFor(latest.current.theme);
        created.on("style.load", () => {
          if (!current) return;
          dress(created, latest.current.theme);
          addLayers(created, []);
          setDrawn((n) => n + 1);
        });
        created.once("style.load", () => {
          if (!current) return;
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

  useEffect(() => {
    if (!drawn) return;
    map?.getSource("bookcases")?.setData(geojson(shown));
    map?.getSource("picked")?.setData(geojson(picked ? [picked] : []));
  }, [map, drawn, shown, picked]);

  // What the search found, brought into view. Not the first time: the map opened on it.
  const opened = useRef(false);
  useEffect(() => {
    if (!map) return;
    if (opened.current && shown.length && !me) map.fitBounds(boundsOf(shown), { padding: 50, maxZoom: 15 });
    opened.current = true;
  }, [map, shown]);

  useEffect(() => {
    if (map && picked) map.easeTo({ center: [picked.lng, picked.lat], zoom: Math.max(map.getZoom(), 15) });
  }, [map, picked]);

  // Around the person, wide enough to have the nearest few bookcases in it.
  useEffect(() => {
    if (!map || !me) return;
    const you = new Marker.current({ element: youElement() }).setLngLat([me.lng, me.lat]).addTo(map);
    map.fitBounds(boundsOf([me, ...shown.slice(0, 4)]), { padding: 60, maxZoom: 15 });
    return () => you.remove();
  }, [map, me]);

  useEffect(() => {
    if (!map || style.current === styleFor(resolvedTheme)) return;
    style.current = styleFor(resolvedTheme);
    map.setStyle(style.current, { diff: false });
  }, [map, resolvedTheme]);

  return (
    <div role="region" aria-label={t("Map of street bookcases")} dir="ltr" className={cn("overflow-hidden bg-accent", className)}>
      <div ref={box} className="h-full w-full" />
    </div>
  );
}
