import { api } from "@/api/client";
import { t } from "@/i18n";
import { DEWEY_PHONE } from "@/lib/dewey";
import { newSecret, requestFor } from "@/lib/signInRequest";

const SECRET_KEY = "shelf_signin_secret";
const NEXT_KEY = "shelf_signin_next";
const NEXT_MS = 30 * 60 * 1000;

// Opens the chat with Dewey with the message typed in. Dewey reads it in every language
// (server/agent/signin.js). With a request he answers with digits, without one with a link.
// t() adds invisible characters to Hebrew, which would hide the words from him.
export const signInUrl = (request) =>
  `https://wa.me/${DEWEY_PHONE.replace(/\D/g, "")}?text=${encodeURIComponent(t("Sign in to Shelf").replace(/[\u2060-\u2069]/g, "") + (request ? `: ${request}` : ""))}`;

// Shelf added to an iPhone's home screen keeps its own sign-in, and a link from WhatsApp
// opens in the browser instead, so there the code is the one that works.
export const signsInByLink = () =>
  window.matchMedia("(max-width: 767px)").matches && !window.matchMedia("(display-mode: standalone)").matches;

// Kept for this tab, so going to WhatsApp and back doesn't start over.
export async function currentRequest() {
  let secret = sessionStorage.getItem(SECRET_KEY);
  if (!secret) sessionStorage.setItem(SECRET_KEY, (secret = newSecret()));
  return requestFor(secret);
}

export async function finishSignIn(digits) {
  const { data } = await api.functions.invoke("finishWhatsAppSignIn", { secret: sessionStorage.getItem(SECRET_KEY), digits });
  if (data.status === "ok") sessionStorage.removeItem(SECRET_KEY);
  return data;
}

// The link Dewey sends opens in a new tab, so remember the page they were on their way to.
export function rememberNext(next) {
  try {
    localStorage.setItem(NEXT_KEY, JSON.stringify({ next, at: Date.now() }));
  } catch { /* private browsing: they land on their shelf */ }
}

export function takeNext() {
  try {
    const saved = JSON.parse(localStorage.getItem(NEXT_KEY));
    localStorage.removeItem(NEXT_KEY);
    return saved && Date.now() - saved.at < NEXT_MS ? saved.next : null;
  } catch {
    return null;
  }
}
