import { api } from "@/api/client";
import { t, tn } from "@/i18n";

// Readers nearby (functions/shared/nearby.ts): initials, or this for someone alone in a small place.
const READER = "A reader near you";
export const readerName = (book) => (book.ownerName === READER ? t("A reader near you") : book.ownerName);
export const shelfOf = ({ ownerName, mine }) => (mine ? t("Your book") : ownerName === t("A reader near you") ? ownerName : t("{ownerName}'s shelf", { ownerName }));

const ask = async (action, more = {}) => (await api.functions.invoke("nearbyShelves", { action, ...more })).data;

export const loadCircles = () => ask("map");
export const loadSharing = () => ask("me");
export const setSharing = (on) => ask("share", { on });
export const loadCircleBooks = async (id) => (await ask("books", { id })).books.map((b) => ({ ...b, ownerName: readerName(b) }));

// On a plank: their own says so, with the initials others see.
export const plankLabel = ({ ownerName, mine }) => (!mine ? ownerName : ownerName === t("A reader near you") ? t("You") : `${t("You")} (${ownerName})`);

// The shelves of everyone they know, once each, to open the same way. `parts` are the friends and each group:
// they overlap, because a friend can be in a group too, so they only narrow it down (Shimon, 31 December 2026).
export function knownShelves(books) {
  const owners = new Map();
  const parts = new Map();
  const list = [];
  for (const b of books) {
    if (b.source === "nearby") continue;
    const groups = b.groups || (b.group_id ? [{ id: b.group_id, name: b.group_name }] : []);
    const friend = b.source === "friend";
    if (friend) parts.set("friends", t("Friends"));
    for (const g of groups) parts.set(g.id, g.name);
    if (!owners.has(b.ownerName)) owners.set(b.ownerName, { shelf: owners.size, tags: new Set() });
    const { shelf, tags } = owners.get(b.ownerName);
    if (friend) tags.add(t("Friend"));
    for (const g of groups) tags.add(g.name);
    list.push({ ...b, shelf, tags, in: [...(friend ? ["friends"] : []), ...groups.map((g) => g.id)] });
  }
  if (!list.length) return null;
  const names = [...parts].map(([id, title]) => ({ id, title })).sort((a, b) => (b.id === "friends") - (a.id === "friends"));
  return { id: "known", area: "", title: t("From people you know"), list, books: list.length, shelves: [...owners.keys()].map((who) => ({ who })), parts: names };
}

// "Rehavia" from "Rehavia, Jerusalem": the rest is in the list under it.
export const circleTitle = ({ title, area }) => title || String(area || "").split(",")[0].trim();
export const circlePlace = ({ area }) => String(area || "").split(",").slice(1).join(",").trim();
// "S.C.", or "3 shelves" when there are several.
export const circleLabel = ({ shelves }) => (shelves.length === 1 && shelves[0].who !== READER ? shelves[0].who : tn(shelves.length, "{count} shelf", "{count} shelves"));
