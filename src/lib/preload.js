import { api, hasSavedSession } from "@/api/client";
import { dashboardTab } from "@/lib/navigation";
import { readerName } from "@/lib/nearby";
import { warm } from "@/lib/remembered";
import { t } from "@/i18n";

// Several parts of a page need the same answer when it opens. Calls made while one is on its
// way share it; `fresh` asks again, for after a change.
function shared(name) {
  let pending = null;
  let latest = null;
  return ({ fresh = false } = {}) => {
    if (pending && !fresh) return pending;
    // An older answer never replaces a newer one: whoever waits for it gets the newer one too.
    const request = api.functions.invoke(name, {}).then((res) => (latest === request ? res.data || {} : latest));
    pending = latest = request;
    const done = () => { if (pending === request) pending = null; };
    request.then(done, done);
    return request;
  };
}

export const getConnections = shared("getMyConnections");
const getFriendBooks = shared("getFriendBooks");
export const getReading = shared("getMyReading");
export const getSharing = shared("shelfPartner");
const getWantToRead = shared("wantToRead");
export const getWants = async (options) => (await getWantToRead(options)).wishes || [];
const getBorrowedBooks = shared("getBorrowedBooks");
export const getBorrowed = async (options) => (await getBorrowedBooks(options)).books || [];

// The books on Browse, each with the name of its owner.
export async function getFeed() {
  const { libraries = [], books = [], friendCount = 0, groupCount = 0, area = "", shareNearby = null } = await getFriendBooks();
  const owners = new Map(libraries.map((l) => [l.id, l.owner_name]));
  return {
    books: books.map((b) => ({ ...b, ownerName: readerName(b) || owners.get(b.library_id) || t("A friend") })),
    friendCount,
    groupCount,
    area,
    shareNearby,
  };
}

export const loadDashboard = () => import("@/pages/Dashboard");

// Opening Shelf used to be a queue: the account, then the dashboard's code, then your shelf,
// and only then the books shared with you. This starts the slowest ones right away.
export function preloadDashboard() {
  const { pathname, search } = window.location;
  if (!["/", "/dashboard"].includes(pathname) || !hasSavedSession()) return;
  loadDashboard().catch(() => {});
  if (dashboardTab(search) === "browse") getFriendBooks().catch(() => {});
}

const log = (e) => console.error("Could not load a tab ahead of time", e);

// What you're reading, at the top of My shelf, loaded at the same time as the books.
export function warmShelf() {
  warm("reading", getReading).catch(log);
}

// The dashboard's other tabs, so switching to one for the first time is quick too.
export function warmDashboard() {
  warm("feed", getFeed).catch(log);
  warm("wants", getWants).catch(log);
  warmShelf();
  warm("borrowed", getBorrowed).catch(log);
}
