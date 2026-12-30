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

// The shelves of people they know, to open the same way: all their friends, and each group.
export function knownShelves(books) {
  const all = new Map();
  for (const b of books) {
    if (b.source === "nearby") continue;
    const id = b.source === "group" ? `group:${b.group_id}` : "friends";
    if (!all.has(id)) all.set(id, { id, area: "", title: b.source === "group" ? b.group_name : t("Your friends"), owners: new Map(), list: [] });
    const { owners, list } = all.get(id);
    if (!owners.has(b.ownerName)) owners.set(b.ownerName, owners.size);
    list.push({ ...b, shelf: owners.get(b.ownerName) });
  }
  return [...all.values()].map(({ owners, list, ...c }) => ({ ...c, list, books: list.length, shelves: [...owners.keys()].map((who) => ({ who })) }));
}

// "Rehavia" from "Rehavia, Jerusalem": the rest is in the list under it.
export const circleTitle = ({ title, area }) => title || String(area || "").split(",")[0].trim();
export const circlePlace = ({ area }) => String(area || "").split(",").slice(1).join(",").trim();
// "S.C.", or "3 shelves" when there are several.
export const circleLabel = ({ shelves }) => (shelves.length === 1 && shelves[0].who !== READER ? shelves[0].who : tn(shelves.length, "{count} shelf", "{count} shelves"));
