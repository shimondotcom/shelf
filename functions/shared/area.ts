import { normEmail } from "./groups.ts";

// Where someone's books are: a neighborhood or town, never an address.
//
// Kept on the library: `address` is the area's name ("Baka, Jerusalem"), and lat/lng its
// centre. People may also give their address (Shimon, December 2026): that itself is never kept,
// only the neighborhood it's in and the spot rounded to about a kilometer. Only saveArea writes them: the database ignores what the
// browser sends (0016). Who sees what:
//   - friends: the area's name, and that rough spot on the map in Browse
//   - people who only share a group: just "near you", when it is
//   - everyone else: nothing
// Nobody is ever shown a distance, and people who only share a group are never on the map.

const NEAR_KM = 10;
const FAR_KM = 100; // too far to swap books in person. Tel Aviv and Jerusalem are 55 km apart
const DAILY_CHANGES = 10; // moving around a lot would show where people in your groups are

const HOOD = ["neighborhood", "sublocality_level_1", "sublocality"];
const CITY = ["locality", "postal_town", "administrative_area_level_3", "administrative_area_level_2", "administrative_area_level_1"];
const STATES = ["US", "CA", "AU"]; // where many towns share a name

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
  const state = STATES.includes(part(["country"], "short_name")) ? part(["administrative_area_level_1"], "short_name") : "";
  const city = part(CITY);
  return { hood: part(HOOD), city, state };
}
const join = (...parts) => [...new Set(parts.filter(Boolean))].join(", ");

// The neighborhood or town of what they typed, or of a location shared in WhatsApp.
// { place } | { lat, lng } -> { name, lat, lng } or null. Whatever else they gave is dropped here.
export async function findArea({ place = "", lat = null, lng = null }: any, lang = "en") {
  // About 100 metres is plenty to find the neighborhood, so Google doesn't get the exact spot.
  const found = place
    ? await google({ address: place }, lang)
    : await google({ latlng: `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}`, result_type: "neighborhood|sublocality|locality|postal_town|administrative_area_level_2" }, lang);
  if (!found) return null;
  const { hood, city, state } = namesOf(found);
  if (!hood && !city) return null; // a whole country, or the sea
  // An address or a shared location is at its own spot, so that friends in one city aren't all
  // at its centre. Rounding is what keeps it rough.
  const spot = place ? found.geometry.location : { lat: Number(lat), lng: Number(lng) };
  const area = (name) => ({ name, lat: round(spot.lat), lng: round(spot.lng) });
  if (hood || !place || isArea(found)) return area(join(hood, city, state));
  // In many places, Israel included, Google knows an address's neighborhood only from its spot.
  const around = await google({ latlng: `${spot.lat.toFixed(3)},${spot.lng.toFixed(3)}`, result_type: "neighborhood" }, lang);
  return area(join(around && namesOf(around).hood, city, state));
}

// Saves where a library's books are. An empty place forgets it.
// -> { area } | { error: "not_found" | "too_many" }
export async function saveArea(entities, user, library, where, lang = "en", now = Date.now()) {
  if (where.place === "") {
    await entities.Library.update(library.id, { address: "", lat: null, lng: null });
    return { area: "" };
  }
  const fresh = await entities.User.get(user.id);
  const changes = (fresh.area_changes || []).filter((at) => now - at < 24 * 3600 * 1000);
  if (changes.length >= DAILY_CHANGES) return { error: "too_many" };
  await entities.User.update(user.id, { area_changes: [...changes, now] });
  const found = await findArea(where, lang);
  if (!found) return { error: "not_found" };
  await entities.Library.update(library.id, { address: found.name, lat: found.lat, lng: found.lng });
  return { area: found.name };
}

const placed = (lib) => typeof lib?.lat === "number" && typeof lib?.lng === "number" && !!lib.address;

// Of someone's libraries, the one that says where they are: home, else the oldest.
export const ownPlace = (libraries) => libraries.filter(placed)
  .sort((a, b) => (b.category === "home" ? 1 : 0) - (a.category === "home" ? 1 : 0) || String(a.created_date).localeCompare(String(b.created_date)))[0] || null;

function km(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// "Baka, Jerusalem" is just "Baka" to someone in Jerusalem.
function shortArea(area, mine) {
  const [parts, own] = [area, mine || ""].map((s) => s.split(", "));
  return parts.length > 1 && parts.slice(1).join() === own.slice(-(parts.length - 1)).join() ? parts[0] : area;
}

const isFar = (away) => away !== null && away > FAR_KM;

// What one person may know about where other libraries are.
// -> { area, places: Map(library id -> { area, near, far, near_rank }) }
// far: a friend known to be too far away to swap books, so their books aren't shown at all.
// Only ever about friends: any difference for people who only share a group would tell
// something about where they live. While either area isn't known it's false.
// near_rank sorts copies of a book, nearest first. For people who only share a group it says
// no more than `near` does.
export function placesFor(libraries, email, friendEmails) {
  const me = normEmail(email);
  const friends = new Set(friendEmails.map(normEmail));
  const mine = ownPlace(libraries.filter((l) => normEmail(l.owner_email) === me));
  const others = libraries.filter((l) => normEmail(l.owner_email) !== me)
    .map((lib) => ({ lib, friend: friends.has(normEmail(lib.owner_email)), away: mine && placed(lib) ? km(mine, lib) : null }))
    .sort((a, b) => (a.away ?? Infinity) - (b.away ?? Infinity) || 0);
  const places = new Map();
  others.forEach(({ lib, friend, away }, i) => {
    const near = away !== null && away <= NEAR_KM;
    places.set(lib.id, {
      area: friend && placed(lib) ? shortArea(lib.address, mine?.address) : "",
      near,
      far: friend && isFar(away),
      near_rank: near ? (friend ? i : 1000) : (friend && away !== null ? 2000 + i : 3000),
    });
  });
  return { area: mine?.address || "", places };
}

// Friends' shelves for the map in Browse, nearest first: what placesFor says, plus the centre
// of the area, rounded again in case an older row is more exact.
// -> { area_at: { lat, lng } | null, shelves: Map(library id -> { area, near, near_rank, lat, lng }) }
export function shelvesFor(libraries, email, friendEmails, { places } = placesFor(libraries, email, friendEmails)) {
  const at = (lib) => (placed(lib) ? { lat: round(lib.lat), lng: round(lib.lng) } : null);
  const me = normEmail(email);
  const friends = new Set(friendEmails.map(normEmail));
  const shelves = new Map(libraries
    .filter((l) => friends.has(normEmail(l.owner_email)) && normEmail(l.owner_email) !== me)
    .map((l) => [l.id, { ...places.get(l.id), ...(at(l) || { lat: null, lng: null }) }]));
  return { area_at: at(ownPlace(libraries.filter((l) => normEmail(l.owner_email) === me))), shelves };
}

const librariesOf = (entities, emails) =>
  entities.Library.filter({ owner_email: { $in: [...new Set(emails.filter(Boolean).flatMap((e) => [e, normEmail(e)]))] } });

// Which of these friends' libraries are too far away. -> Set of library ids
export async function farLibraries(entities, email, friendEmails) {
  const { places } = placesFor(await librariesOf(entities, [email, ...friendEmails]), email, friendEmails);
  return new Set([...places].filter(([, p]) => p.far).map(([id]) => id));
}

// Someone used a friend's invite link: are they too far apart to swap books?
// -> { known: did the first one say where they are, far }
export async function apart(entities, email, other) {
  const libraries = await librariesOf(entities, [email, other]);
  const [mine, theirs] = [email, other].map((e) => ownPlace(libraries.filter((l) => normEmail(l.owner_email) === normEmail(e))));
  return { known: !!mine, far: !!mine && !!theirs && isFar(km(mine, theirs)) };
}
