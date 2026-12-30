import { metersApart, ownPlace, NEAR_KM } from "./area.js";
import { normEmail, publicName } from "./groups.js";
import { allPartners, household, withPartners } from "./household.js";
import { connectionsOf } from "./invites.js";
import { allOutlines, isTown } from "./outlines.js";
import { CURRENCIES, currencyFor, depositsEnabled, money } from "./deposits.js";
import { publicBook } from "./publicShelf.js";
const HOOD_RADIUS = 350;
const TOWN_RADIUS = 1250;
const ALONE_RADIUS = 2500;
const READER = "A reader near you";
const NO_NAME = ["A member", "Friend from WhatsApp"];
function initials(name) {
  const known = publicName(name, "");
  if (!known || NO_NAME.includes(known)) return "";
  const words = known.split(/\s+/).map((w) => w.match(new RegExp("[\\p{L}\\p{N}]\\p{M}*", "u"))?.[0]).filter(Boolean);
  return [.../* @__PURE__ */ new Set([0, words.length - 1])].map((i) => words[i] ? `${words[i].toUpperCase()}.` : "").join("");
}
const homesOf = (entities, email) => entities.Library.filter({ owner_email: { $in: [.../* @__PURE__ */ new Set([email, normEmail(email)])] } });
const idOf = (place) => place.outline?.id || `${place.lat},${place.lng}`;
const usualDeposit = (owner) => {
  const c = currencyFor(owner);
  return depositsEnabled() ? money(CURRENCIES[c].suggested, c) : "";
};
async function sharedShelves(entities) {
  const users = (await entities.User.filter({ share_nearby: "true" })).filter((u) => u.share_nearby === true && !u.disabled && !u.agent_state?.underage);
  if (!users.length) return [];
  const emails = [...new Set(users.flatMap((u) => [u.email, normEmail(u.email)]))];
  const [outlineOf, libraries, books] = await Promise.all([
    allOutlines(entities),
    entities.Library.filter({ owner_email: { $in: emails } }, null, 5e3),
    entities.Book.filter({ owner_email: { $in: emails } }, null, 2e4)
  ]);
  const of = (rows, u) => rows.filter((r) => normEmail(r.owner_email) === normEmail(u.email));
  const shelves = users.flatMap((u) => {
    const home = ownPlace(of(libraries, u));
    const lent = of(books, u).filter((b) => b.status !== "personal");
    if (!home || !lent.length) return [];
    const place = { name: home.address, lat: home.lat, lng: home.lng };
    return [{ email: normEmail(u.email), name: u.full_name, deposit: usualDeposit(u), place: { ...place, outline: outlineOf(place) }, books: lent }];
  });
  const count = /* @__PURE__ */ new Map();
  for (const s of shelves) count.set(idOf(s.place), (count.get(idOf(s.place)) || 0) + 1);
  return shelves.map(({ name, ...s }) => {
    const alone = count.get(idOf(s.place)) === 1 && isTown(s.place.name);
    return { ...s, alone, who: !alone && initials(name) || READER };
  });
}
async function circles(entities, user) {
  const [all, mine, homes] = await Promise.all([sharedShelves(entities), household(entities, user.email), homesOf(entities, user.email)]);
  const home = ownPlace(homes);
  const byPlace = /* @__PURE__ */ new Map();
  for (const s of all) byPlace.set(idOf(s.place), [...byPlace.get(idOf(s.place)) || [], s]);
  return [...byPlace].map(([id, shelves]) => {
    const { name, lat, lng, outline } = shelves[0].place;
    return {
      id,
      area: name,
      lat,
      lng,
      radius: shelves[0].alone ? ALONE_RADIUS : isTown(name) ? TOWN_RADIUS : HOOD_RADIUS,
      line: outline?.line || null,
      shelves: shelves.map((s) => ({ who: s.who, books: s.books.length })).sort((a, b) => b.books - a.books),
      books: shelves.reduce((n, s) => n + s.books.length, 0),
      mine: shelves.some((s) => mine.includes(s.email))
    };
  }).sort((a, b) => (home ? metersApart(home, a) - metersApart(home, b) : 0) || b.books - a.books);
}
const asNeighbor = (b, shelf) => ({ ...publicBook(b), library_id: null, source: "nearby", ownerName: shelf.who, area: "", near: true, ...shelf.deposit && { deposit: shelf.deposit } });
const newestFirst = (a, b) => (a.status === "available" ? 0 : 1) - (b.status === "available" ? 0 : 1) || String(b.created_date).localeCompare(String(a.created_date));
async function booksInCircle(entities, user, id) {
  const [all, mine] = await Promise.all([sharedShelves(entities), household(entities, user.email)]);
  const own = (s) => mine.includes(s.email);
  return all.filter((s) => idOf(s.place) === id).sort((a, b) => own(b) - own(a) || b.books.length - a.books.length).flatMap((s, i) => s.books.map((b) => ({ ...asNeighbor(b, s), shelf: i, ...own(s) && { mine: true } })).sort(newestFirst));
}
async function booksAround(entities, email, libraries = null) {
  const me = normEmail(email);
  const [homes, all] = await Promise.all([
    libraries || homesOf(entities, email),
    sharedShelves(entities)
  ]);
  const home = ownPlace(homes.filter((l) => normEmail(l.owner_email) === me));
  if (!home || !all.length) return [];
  const mine = withPartners(await allPartners(entities), [me]);
  return all.map((s) => ({ ...s, away: metersApart(home, s.place) })).filter((s) => s.away <= NEAR_KM * 1e3 && !mine.includes(s.email)).sort((a, b) => a.away - b.away).flatMap((s) => s.books.map((b) => ({ ...asNeighbor(b, s), owner_email: s.email })));
}
async function neighborName(entities, user, ownerEmail) {
  const owner = normEmail(ownerEmail);
  if (!owner || owner === normEmail(user.email)) return null;
  const [lender] = await entities.User.filter({ email: { $in: [.../* @__PURE__ */ new Set([ownerEmail, owner])] } }, null, 1);
  if (!lender?.share_nearby) return null;
  const [owners, connections, groups] = await Promise.all([
    household(entities, owner),
    connectionsOf(entities, user.email),
    entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" })
  ]);
  if (owners.includes(normEmail(user.email)) || connections.some((c) => c.status === "accepted" && owners.includes(normEmail(c.email)))) return null;
  if (groups.length && (await entities.GroupMembership.filter({ group_id: { $in: groups.map((g) => g.group_id) }, status: "active" })).some((m) => owners.includes(normEmail(m.user_email)))) return null;
  return (await sharedShelves(entities)).find((s) => s.email === owner)?.who || READER;
}
async function nearbyState(entities, user) {
  const [fresh, libraries] = await Promise.all([
    entities.User.get(user.id),
    homesOf(entities, user.email)
  ]);
  const home = ownPlace(libraries);
  return { share: fresh.share_nearby ?? null, area: home?.address || "", at: home ? { lat: home.lat, lng: home.lng } : null };
}
async function shareNearby(entities, user, on) {
  const { area } = await nearbyState(entities, user);
  if (on && !area) return { needs_area: true };
  await entities.User.update(user.id, { share_nearby: on });
  return { share: on, area };
}
export {
  READER,
  booksAround,
  booksInCircle,
  circles,
  initials,
  nearbyState,
  neighborName,
  shareNearby,
  sharedShelves
};
