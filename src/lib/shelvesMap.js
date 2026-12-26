// The shelves view in Browse: friends' shelves, on a map and one after the other.

const isPlaced = (s) => typeof s.lat === "number" && typeof s.lng === "number";
export const placedShelves = (shelves) => shelves.filter(isPlaced);

// Friends' libraries that have books to show, nearest first, with their books: the ones that
// can be borrowed now, then the newest. Shelf is for people nearby (Shimon, December 2026), so
// a shelf too far away to swap books (`far`, from placesFor) isn't here at all.
export function shelvesOf(libraries, books) {
  const byLibrary = new Map();
  books.filter((b) => b.source === "friend").forEach((b) => {
    if (!byLibrary.has(b.library_id)) byLibrary.set(b.library_id, []);
    byLibrary.get(b.library_id).push(b);
  });
  const owned = (lib) => byLibrary.get(lib.id)[0].ownerName;
  const free = (b) => (b.status === "available" ? 0 : 1);
  const shown = libraries.filter((l) => byLibrary.has(l.id) && !l.far);
  return shown
    .map((lib) => ({
      ...lib,
      ownerName: owned(lib),
      // Someone with two libraries has two shelves, told apart by name.
      label: shown.filter((l) => owned(l) === owned(lib)).length > 1 ? lib.name : "",
      books: byLibrary.get(lib.id).sort((a, b) => free(a) - free(b) || new Date(b.created_date || 0) - new Date(a.created_date || 0)),
    }))
    .sort((a, b) => a.near_rank - b.near_rank || b.books.length - a.books.length);
}

// The city someone gave without a neighborhood ("Tel Aviv-Yafo", "Austin, TX"), when a friend's
// shelf is at its centre too. "" when they gave more, or nobody is there with them.
export function sharedTown(shelves, me, area) {
  const town = (area || "").replace(/, [A-Z]{2,3}$/, "");
  if (!me || !town || town.includes(", ")) return "";
  return shelves.some((s) => s.lat === me.lat && s.lng === me.lng) ? town : "";
}

// Where the map opens: around me and the shelves near me, or everyone's when none is near.
export function startingPlaces(shelves, me) {
  const near = shelves.filter((s) => s.near);
  return [...(near.length ? near : shelves), ...(me ? [me] : [])];
}

// Labels that would cover each other become one. `project` gives a place's spot on the screen.
// -> [{ lat, lng, shelves, together }], together: they're all in the same place, so zooming in
// won't part them
export function groupPins(shelves, project) {
  const pins = [];
  for (const shelf of shelves) {
    const at = project(shelf);
    const pin = pins.find((p) => Math.abs(p.at.x - at.x) < 96 && Math.abs(p.at.y - at.y) < 40);
    if (pin) pin.shelves.push(shelf);
    else pins.push({ at, lat: shelf.lat, lng: shelf.lng, shelves: [shelf] });
  }
  return pins.map(({ at: _at, ...pin }) => ({
    ...pin,
    together: pin.shelves.every((s) => s.lat === pin.lat && s.lng === pin.lng),
  }));
}
