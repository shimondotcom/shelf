import { metersApart, ownPlace, NEAR_KM } from "./area.ts";
import { normEmail, publicName } from "./groups.ts";
import { allPartners, household, withPartners } from "./household.ts";
import { connectionsOf } from "./invites.ts";
import { allOutlines, isTown } from "./outlines.ts";
import { CURRENCIES, currencyFor, depositsEnabled, money } from "./deposits.ts";
import { publicBook } from "./publicShelf.ts";

// Sharing with readers nearby (Shimon, 30 December 2026: "just like listing your house on Airbnb").
// Someone who turns it on (users.extra.share_nearby) lends to anyone on Shelf around them, without a
// friendship or a group, and says yes or no to each request. It's off until they say yes themselves.
//
// What someone who isn't their friend sees, only when signed in:
//   - the line around their neighborhood on the map of shelves, or where nobody drew one, a circle
//     around the middle of the neighborhood or town as Google gives it, never around the home. One
//     for everyone in it
//   - initials, how many books and which. Never a name, a username or anything that leads to one,
//     such as the library's id. The name comes with a yes (respondLendingRequest).
//   - `deposit`: what the owner will most likely ask for. Someone who doesn't know the borrower
//     lends with a deposit unless they take it off for that request (Shimon, the same day: "someone
//     I don't know, 100%"), so whoever asks sees it before asking.
// One shelf alone in a whole town gets no initials, because in a small place
// they could be enough to know who it is.
//
// `entities` is a service-role entity client.

// Half of what they were at first: too big on a phone (Shimon, 30 December 2026).
const HOOD_RADIUS = 350; // metres
const TOWN_RADIUS = 500; // the middle of the town, not all of it: 2.5 km looked wrong (Shimon, the same day)
export const READER = "A reader near you"; // for someone without a name, or whose initials say too much

const NO_NAME = ["A member", "Friend from WhatsApp"];
export function initials(name) {
  const known = publicName(name, "");
  if (!known || NO_NAME.includes(known)) return "";
  const words = known.split(/\s+/).map((w) => w.match(/[\p{L}\p{N}]\p{M}*/u)?.[0]).filter(Boolean);
  return [...new Set([0, words.length - 1])].map((i) => (words[i] ? `${words[i].toUpperCase()}.` : "")).join("");
}

const homesOf = (entities, email) => entities.Library.filter({ owner_email: { $in: [...new Set([email, normEmail(email)])] } });
const idOf = (place) => place.outline?.id || `${place.lat},${place.lng}`;

const usualDeposit = (owner) => { const c = currencyFor(owner); return depositsEnabled() ? money(CURRENCIES[c].suggested, c) : ""; };

// Everyone who shares nearby and has said where they are, with the books they lend.
// -> [{ email, who, place: { name, lat, lng }, alone, books }]
export async function sharedShelves(entities) {
  // Text in `extra`, so the database compares it with "true", not with a yes or no.
  const users = (await entities.User.filter({ share_nearby: "true" })).filter((u) => u.share_nearby === true && !u.disabled && !u.agent_state?.underage);
  if (!users.length) return [];
  const emails = [...new Set(users.flatMap((u) => [u.email, normEmail(u.email)]))];
  const [outlineOf, libraries, books] = await Promise.all([
    allOutlines(entities),
    entities.Library.filter({ owner_email: { $in: emails } }, null, 5000),
    entities.Book.filter({ owner_email: { $in: emails } }, null, 20000),
  ]);
  const of = (rows, u) => rows.filter((r) => normEmail(r.owner_email) === normEmail(u.email));
  const shelves = users.flatMap((u) => {
    const home = ownPlace(of(libraries, u));
    const lent = of(books, u).filter((b) => b.status !== "personal");
    if (!home || !lent.length) return [];
    const place = { name: home.address, lat: home.lat, lng: home.lng };
    return [{ email: normEmail(u.email), name: u.full_name, deposit: usualDeposit(u), place: { ...place, outline: outlineOf(place) }, books: lent }];
  });
  const count = new Map();
  for (const s of shelves) count.set(idOf(s.place), (count.get(idOf(s.place)) || 0) + 1);
  return shelves.map(({ name, ...s }) => {
    const alone = count.get(idOf(s.place)) === 1 && isTown(s.place.name);
    return { ...s, alone, who: (!alone && initials(name)) || READER };
  });
}

// The circles on the map, those around the person first. mine: one of the shelves in it is theirs.
// line: the neighborhood's outline, when there is one; else the circle is drawn from the radius.
// -> [{ id, area, lat, lng, radius, line, shelves: [{ who, books }], books, mine }]
export async function circles(entities, user) {
  const [all, mine, homes] = await Promise.all([sharedShelves(entities), household(entities, user.email), homesOf(entities, user.email)]);
  const home = ownPlace(homes);
  const byPlace = new Map();
  for (const s of all) byPlace.set(idOf(s.place), [...(byPlace.get(idOf(s.place)) || []), s]);
  return [...byPlace].map(([id, shelves]) => {
    const { name, lat, lng, outline } = shelves[0].place;
    return {
      id, area: name, lat, lng,
      radius: isTown(name) ? TOWN_RADIUS : HOOD_RADIUS,
      line: outline?.line || null,
      shelves: shelves.map((s) => ({ who: s.who, books: s.books.length })).sort((a, b) => b.books - a.books),
      books: shelves.reduce((n, s) => n + s.books.length, 0),
      mine: shelves.some((s) => mine.includes(s.email)),
    };
  }).sort((a, b) => (home ? metersApart(home, a) - metersApart(home, b) : 0) || b.books - a.books);
}

// A book as someone who only lives nearby sees it. Its library would lead to the owner's name.
const asNeighbor = (b, shelf) => ({ ...publicBook(b), library_id: null, source: "nearby", ownerName: shelf.who, area: "", near: true, ...(shelf.deposit && { deposit: shelf.deposit }) });
const newestFirst = (a, b) => (a.status === "available" ? 0 : 1) - (b.status === "available" ? 0 : 1) || String(b.created_date).localeCompare(String(a.created_date));

// The books in one circle. The person's own come first, as others see them, marked `mine` (Shimon, 30 December
// 2026: "why wouldn't you show my own books on the shelf?"). `shelf` tells apart people with the same initials.
export async function booksInCircle(entities, user, id) {
  const [all, mine] = await Promise.all([sharedShelves(entities), household(entities, user.email)]);
  const own = (s) => mine.includes(s.email);
  return all.filter((s) => idOf(s.place) === id)
    .sort((a, b) => own(b) - own(a) || b.books.length - a.books.length)
    .flatMap((s, i) => s.books.map((b) => ({ ...asNeighbor(b, s), shelf: i, ...(own(s) && { mine: true }) })).sort(newestFirst));
}

// The books around someone, nearest shelf first: nothing before they say where they are.
// The books come with their owner_email, for functions only: leave it out of any answer.
export async function booksAround(entities, email, libraries = null) {
  const me = normEmail(email);
  const [homes, all] = await Promise.all([
    libraries || homesOf(entities, email), sharedShelves(entities),
  ]);
  const home = ownPlace(homes.filter((l) => normEmail(l.owner_email) === me));
  if (!home || !all.length) return [];
  const mine = withPartners(await allPartners(entities), [me]);
  return all.map((s) => ({ ...s, away: metersApart(home, s.place) }))
    .filter((s) => s.away <= NEAR_KM * 1000 && !mine.includes(s.email))
    .sort((a, b) => a.away - b.away)
    .flatMap((s) => s.books.map((b) => ({ ...asNeighbor(b, s), owner_email: s.email })));
}

// What to call the owner of a book when this person only knows them from nearby, or null when they
// may know the name: a friend, someone in a group of theirs, or an owner who doesn't share nearby.
export async function neighborName(entities, user, ownerEmail) {
  const owner = normEmail(ownerEmail);
  if (!owner || owner === normEmail(user.email)) return null;
  const [lender] = await entities.User.filter({ email: { $in: [...new Set([ownerEmail, owner])] } }, null, 1);
  if (!lender?.share_nearby) return null;
  const [owners, connections, groups] = await Promise.all([
    household(entities, owner), connectionsOf(entities, user.email),
    entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" }),
  ]);
  if (owners.includes(normEmail(user.email)) || connections.some((c) => c.status === "accepted" && owners.includes(normEmail(c.email)))) return null;
  if (groups.length && (await entities.GroupMembership.filter({ group_id: { $in: groups.map((g) => g.group_id) }, status: "active" })).some((m) => owners.includes(normEmail(m.user_email)))) return null;
  return (await sharedShelves(entities)).find((s) => s.email === owner)?.who || READER;
}

// -> { share: true, false, or null when they were never asked, area, town, at: the middle of their own area }
// town: they said only the town. Neighbors find a shelf by its neighborhood, so someone who shares is asked
// for it once (Shimon, 30 December 2026: "really should be specific to a neighborhood").
export async function nearbyState(entities, user) {
  const [fresh, libraries] = await Promise.all([
    entities.User.get(user.id), homesOf(entities, user.email),
  ]);
  const home = ownPlace(libraries);
  return { share: fresh.share_nearby ?? null, area: home?.address || "", town: !!home && isTown(home.address), at: home ? { lat: home.lat, lng: home.lng } : null };
}

// -> { share, area, town } | { needs_area: true }: it waits until they've said where they are
export async function shareNearby(entities, user, on) {
  const { area, town } = await nearbyState(entities, user);
  if (on && !area) return { needs_area: true };
  await entities.User.update(user.id, { share_nearby: on });
  return { share: on, area, town };
}
