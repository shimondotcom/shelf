import { normEmail } from "./groups.js";
const NEAR_KM = 10;
const FAR_KM = 100;
const DAILY_CHANGES = 10;
const HOOD = ["neighborhood", "sublocality_level_1", "sublocality"];
const CITY = ["locality", "postal_town", "administrative_area_level_3", "administrative_area_level_2", "administrative_area_level_1"];
const STATES = ["US", "CA", "AU"];
const round = (n) => Math.round(n * 100) / 100;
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
  const { hood, city, state, country } = namesOf(found);
  if (!hood && !city) return null;
  const area = (name, r) => ({ name, lat: round(r.geometry.location.lat), lng: round(r.geometry.location.lng) });
  if (isArea(found)) return area(join(hood, city, state), found);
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
const placed = (lib) => typeof lib?.lat === "number" && typeof lib?.lng === "number" && !!lib.address;
const ownPlace = (libraries) => libraries.filter(placed).sort((a, b) => (b.category === "home" ? 1 : 0) - (a.category === "home" ? 1 : 0) || String(a.created_date).localeCompare(String(b.created_date)))[0] || null;
function km(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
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
function shelvesFor(libraries, email, friendEmails, { places } = placesFor(libraries, email, friendEmails)) {
  const at = (lib) => placed(lib) ? { lat: round(lib.lat), lng: round(lib.lng) } : null;
  const me = normEmail(email);
  const friends = new Set(friendEmails.map(normEmail));
  const shelves = new Map(libraries.filter((l) => friends.has(normEmail(l.owner_email)) && normEmail(l.owner_email) !== me).map((l) => [l.id, { ...places.get(l.id), ...at(l) || { lat: null, lng: null } }]));
  return { area_at: at(ownPlace(libraries.filter((l) => normEmail(l.owner_email) === me))), shelves };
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
  apart,
  farLibraries,
  findArea,
  ownPlace,
  placesFor,
  saveArea,
  shelvesFor
};
