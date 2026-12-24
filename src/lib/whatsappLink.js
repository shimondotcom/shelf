import { api } from "@/api/client";
import { t } from "@/i18n";
import { DEWEY_PHONE } from "@/lib/dewey";

const CONNECT_PATH = "/connect-whatsapp";
const PHONE_ONLY = /@phone\.shelf\.is$/i;

// Where to send someone after signing in: the "connect WhatsApp" step, then `next`.
// The step passes straight through when they've connected or skipped it before.
export const afterSignIn = (next) =>
  next.startsWith(CONNECT_PATH) ? next : `${CONNECT_PATH}?next=${encodeURIComponent(next)}`;

// Opens a WhatsApp chat with Dewey with the code filled in.
export const whatsAppUrl = (code) =>
  `https://wa.me/${DEWEY_PHONE.replace(/\D/g, "")}?text=${encodeURIComponent(t("Connect my Shelf account: {code}", { code }).replace(/[\u2060-\u2069]/g, ""))}`;

// "+972541234567" -> "+972 •••• 4567"
export const maskPhone = (phone) => `${phone.slice(0, 4)} •••• ${phone.slice(-4)}`;

export const wantsWhatsAppStep = (user) => !!user && !PHONE_ONLY.test(user.email) && !user.whatsapp_step_skipped_at;
export const skipWhatsAppStep = () => api.auth.updateMe({ whatsapp_step_skipped_at: new Date().toISOString() });

export const getWhatsAppLink = async () => (await api.functions.invoke("getWhatsAppLink", {})).data;
export const startWhatsAppLink = async () => (await api.functions.invoke("startWhatsAppLink", {})).data;
export const disconnectWhatsApp = async () => (await api.functions.invoke("disconnectWhatsApp", {})).data;
export const setAlertChannel = async (channel) => (await api.functions.invoke("setAlertChannel", { channel })).data;
