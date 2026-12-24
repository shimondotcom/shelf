import { t } from "@/i18n";

// People who signed up by texting Dewey have a placeholder address that means nothing to
// anyone and gets no mail. Never show it (functions/shared/groups.ts does the same).
export const isPlaceholderEmail = (email) => String(email || "").trim().toLowerCase().endsWith("@phone.shelf.is");
export const shownEmail = (email) => (isPlaceholderEmail(email) ? "" : email || "");

// What to call someone who may not have given a name. Some records have the address as the name.
export const personName = (name, email, fromWhatsApp = t("Someone from WhatsApp")) =>
  shownEmail(name) || shownEmail(email) || (name || email ? fromWhatsApp : "");
