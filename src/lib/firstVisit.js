import { isPhoneOnly } from "@/lib/whatsappLink";

// Someone who has just made an account on the website sees the map of shelves first, not an empty shelf of
// their own (Shimon, 30 December 2026). Once, and only when they came for no page in particular; after that
// Shelf opens on My shelf, where the tour is. People from WhatsApp get the map from Dewey.
const SEEN = "shelf_map_seen";
const NEW_FOR = 24 * 60 * 60 * 1000;

export const sawMap = () => localStorage.setItem(SEEN, "true");
export const startsOnMap = (user, search, now = Date.now()) =>
  !search && !isPhoneOnly(user) && !localStorage.getItem(SEEN) && now - new Date(user.created_date).getTime() < NEW_FOR;
