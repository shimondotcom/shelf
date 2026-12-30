import { normEmail } from "./groups.js";
const NEAR_KM = 10;
const FAR_KM = 100;
const DAILY_CHANGES = 10;
const HOOD = ["neighborhood", "sublocality_level_1", "sublocality"];
const CITY = ["locality", "postal_town", "administrative_area_level_3", "administrative_area_level_2", "administrative_area_level_1"];
const STATES = ["US", "CA", "AU"];
const round = (n, places = 2) => Number(n.toFixed(places));
async function google(params, lang) {
  const query = new URLSearchParams({ ...params, language: lang || "en", key: Deno.env.get("GOOGLE_MAPS_API_KEY") || "" });
  const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${query}`);
  const data = await res.json();
  if (data.status === "ZERO_RESULTS" || data.status === "INVALID_REQUEST") return null;
  if (data.status !== "OK") throw new Error(`area lookup failed: ${data.status}`);
  return data.results[0] || null;
}
const isArea = (r) => (r?.types || []).some((t) => HOOD.includes(t) || CITY.includes(t));
function namesOf(result) {
  const part = (types, key = "long_name") => {
    for (const t of types) {
      const c = (result.address_components || []).find((x) => x.types.includes(t));
      if (c) return c[key];
    }
    return "";
  };
  const country = part(["country"]);
  const state = STATES.includes(part(["country"], "short_name")) ? part(["administrative_area_level_1"], "short_name") : "";
  const city = part(CITY);
  return { hood: part(HOOD), city, state, country };
}
const join = (...parts) => [...new Set(parts.filter(Boolean))].join(", ");
async function findArea({ place = "", lat = null, lng = null }, lang = "en") {
  const found = place ? await google({ address: place }, lang) : await google({ latlng: `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}`, result_type: "neighborhood|sublocality|locality|postal_town|administrative_area_level_2" }, lang);
  if (!found) return null;
  let { hood, city, state, country } = namesOf(found);
  if (!hood && !city) return null;
  const area = (name, r) => {
    const places = cityOf(name) === name ? 2 : 3;
    return { name, lat: round(r.geometry.location.lat, places), lng: round(r.geometry.location.lng, places) };
  };
  if (isArea(found)) return area(join(hood, city, state), found);
  if (!hood) {
    const { lat: y, lng: x } = found.geometry.location;
    const around = await google({ latlng: `${y.toFixed(3)},${x.toFixed(3)}`, result_type: "neighborhood" }, lang);
    hood = around ? namesOf(around).hood : "";
  }
  for (const [name, asked] of [[join(hood, city, state), hood && join(hood, city, state, country)], [join(city, state), city && join(city, state, country)]]) {
    const r = asked && await google({ address: asked }, lang);
    if (isArea(r)) return area(name, r);
  }
  return null;
}
async function saveArea(entities, user, library, where, lang = "en", now = Date.now()) {
  if (where.place === "") {
    await entities.Library.update(library.id, { address: "", lat: null, lng: null });
    return { area: "" };
  }
  const fresh = await entities.User.get(user.id);
  const changes = (fresh.area_changes || []).filter((at) => now - at < 24 * 3600 * 1e3);
  if (changes.length >= DAILY_CHANGES) return { error: "too_many" };
  await entities.User.update(user.id, { area_changes: [...changes, now] });
  const found = await findArea(where, lang);
  if (!found) return { error: "not_found" };
  await entities.Library.update(library.id, { address: found.name, lat: found.lat, lng: found.lng });
  return { area: found.name };
}
function cityOf(area) {
  const parts = String(area || "").split(", ");
  const state = parts.length > 1 && /^[A-Z]{2,3}$/.test(parts.at(-1)) ? parts.pop() : "";
  return [parts.at(-1), state].filter(Boolean).join(", ");
}
const placed = (lib) => typeof lib?.lat === "number" && typeof lib?.lng === "number" && !!lib.address;
const ownPlace = (libraries) => libraries.filter(placed).sort((a, b) => (b.category === "home" ? 1 : 0) - (a.category === "home" ? 1 : 0) || String(a.created_date).localeCompare(String(b.created_date)))[0] || null;
function km(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const metersApart = (a, b) => km(a, b) * 1e3;
function shortArea(area, mine) {
  const [parts, own] = [area, mine || ""].map((s) => s.split(", "));
  return parts.length > 1 && parts.slice(1).join() === own.slice(-(parts.length - 1)).join() ? parts[0] : area;
}
const isFar = (away) => away !== null && away > FAR_KM;
function placesFor(libraries, email, friendEmails) {
  const me = normEmail(email);
  const friends = new Set(friendEmails.map(normEmail));
  const mine = ownPlace(libraries.filter((l) => normEmail(l.owner_email) === me));
  const others = libraries.filter((l) => normEmail(l.owner_email) !== me).map((lib) => ({ lib, friend: friends.has(normEmail(lib.owner_email)), away: mine && placed(lib) ? km(mine, lib) : null })).sort((a, b) => (a.away ?? Infinity) - (b.away ?? Infinity) || 0);
  const places = /* @__PURE__ */ new Map();
  others.forEach(({ lib, friend, away }, i) => {
    const near = away !== null && away <= NEAR_KM;
    places.set(lib.id, {
      area: friend && placed(lib) ? shortArea(lib.address, mine?.address) : "",
      near,
      far: friend && isFar(away),
      near_rank: near ? friend ? i : 1e3 : friend && away !== null ? 2e3 + i : 3e3
    });
  });
  return { area: mine?.address || "", places };
}
const librariesOf = (entities, emails) => entities.Library.filter({ owner_email: { $in: [...new Set(emails.filter(Boolean).flatMap((e) => [e, normEmail(e)]))] } });
async function farLibraries(entities, email, friendEmails) {
  const { places } = placesFor(await librariesOf(entities, [email, ...friendEmails]), email, friendEmails);
  return new Set([...places].filter(([, p]) => p.far).map(([id]) => id));
}
async function apart(entities, email, other) {
  const libraries = await librariesOf(entities, [email, other]);
  const [mine, theirs] = [email, other].map((e) => ownPlace(libraries.filter((l) => normEmail(l.owner_email) === normEmail(e))));
  return { known: !!mine, far: !!mine && !!theirs && isFar(km(mine, theirs)) };
}
export {
  FAR_KM,
  NEAR_KM,
  apart,
  cityOf,
  farLibraries,
  findArea,
  metersApart,
  ownPlace,
  placesFor,
  saveArea
};
