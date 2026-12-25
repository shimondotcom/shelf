import { normEmail } from "./groups.js";
import { ownPlace } from "./area.js";
import { isPhoneOnly } from "./whatsapp.js";
import { zonesFor } from "./nudges.js";
const HOUR = 60 * 60 * 1e3;
const DAY = 24 * HOUR;
const BEFORE_SUNSET = 40 * 60 * 1e3;
const STARS = -8.5;
const PLACES = {
  "America/New_York": [40.7, -74],
  "America/Chicago": [41.9, -87.6],
  "America/Denver": [39.7, -105],
  "America/Los_Angeles": [34.1, -118.2],
  "America/Phoenix": [33.4, -112.1],
  "America/Anchorage": [61.2, -149.9],
  "Pacific/Honolulu": [21.3, -157.9],
  "America/Halifax": [44.6, -63.6],
  "Africa/Cairo": [30, 31.2],
  "Africa/Johannesburg": [-26.2, 28],
  "Europe/Athens": [38, 23.7],
  "Europe/Amsterdam": [52.4, 4.9],
  "Europe/Brussels": [50.8, 4.4],
  "Europe/Paris": [48.9, 2.4],
  "Europe/Madrid": [40.4, -3.7],
  "Atlantic/Canary": [28.1, -15.4],
  "Europe/Rome": [41.9, 12.5],
  "Europe/Zurich": [47.4, 8.5],
  "Europe/Vienna": [48.2, 16.4],
  "Europe/London": [51.5, -0.1],
  "Europe/Copenhagen": [55.7, 12.6],
  "Europe/Stockholm": [59.3, 18.1],
  "Europe/Oslo": [59.9, 10.8],
  "Europe/Warsaw": [52.2, 21],
  "Europe/Berlin": [52.5, 13.4],
  "America/Mexico_City": [19.4, -99.1],
  "America/Cancun": [21.2, -86.9],
  "America/Hermosillo": [29.1, -111],
  "America/Tijuana": [32.5, -117],
  "America/Argentina/Buenos_Aires": [-34.6, -58.4],
  "America/Sao_Paulo": [-23.6, -46.6],
  "America/Manaus": [-3.1, -60],
  "America/Rio_Branco": [-10, -67.8],
  "America/Noronha": [-3.9, -32.4],
  "America/Santiago": [-33.4, -70.7],
  "America/Bogota": [4.7, -74.1],
  "Australia/Sydney": [-33.9, 151.2],
  "Australia/Brisbane": [-27.5, 153],
  "Australia/Adelaide": [-34.9, 138.6],
  "Australia/Darwin": [-12.5, 130.8],
  "Australia/Perth": [-32, 115.9],
  "Pacific/Auckland": [-36.8, 174.8],
  "Asia/Singapore": [1.4, 103.8],
  "Asia/Shanghai": [31.2, 121.5],
  "Europe/Istanbul": [41, 29],
  "Asia/Kolkata": [19.1, 72.9],
  "Europe/Lisbon": [38.7, -9.1],
  "Europe/Dublin": [53.3, -6.3],
  "Asia/Hong_Kong": [22.3, 114.2],
  "Asia/Taipei": [25, 121.5],
  "Asia/Beirut": [33.9, 35.5],
  "Asia/Amman": [31.9, 35.9],
  "Asia/Riyadh": [24.7, 46.7],
  "Asia/Dubai": [25.2, 55.3],
  "Asia/Jerusalem": [31.8, 35.2]
};
const JERUSALEM = PLACES["Asia/Jerusalem"];
const ANYWHERE = [JERUSALEM, PLACES["America/New_York"], PLACES["America/Los_Angeles"]];
const sin = (d) => Math.sin(d * Math.PI / 180);
const cos = (d) => Math.cos(d * Math.PI / 180);
function sunDown([lat, lng], date, altitude) {
  const noon = date + 12 * HOUR - lng / 15 * HOUR;
  const n = (noon - Date.UTC(2e3, 0, 1, 12)) / DAY;
  const m = 357.5291 + 0.98560028 * n;
  const l = m + 1.9148 * sin(m) + 0.02 * sin(2 * m) + 3e-4 * sin(3 * m) + 282.9372;
  const transit = noon + (53e-4 * sin(m) - 69e-4 * sin(2 * l)) * DAY;
  const sinDec = sin(l) * sin(23.44);
  const c = (sin(altitude) - sin(lat) * sinDec) / (cos(lat) * Math.sqrt(1 - sinDec ** 2));
  return transit + Math.acos(Math.max(-1, Math.min(1, c))) / (2 * Math.PI) * DAY;
}
const sunTime = ([, lng], now) => new Date(now.getTime() + lng / 15 * HOUR);
const HOLIDAYS = ["1 Tishri", "2 Tishri", "10 Tishri", "15 Tishri", "22 Tishri", "15 Nisan", "21 Nisan", "6 Sivan"];
const ABROAD = ["16 Tishri", "23 Tishri", "16 Nisan", "22 Nisan", "7 Sivan"];
const hebrew = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "UTC", day: "numeric", month: "long" });
const inIsrael = ([lat, lng]) => lat > 29.4 && lat < 33.4 && lng > 34.2 && lng < 35.9;
function restDay(place, date) {
  if (new Date(date).getUTCDay() === 6) return true;
  const day = hebrew.format(date);
  return HOLIDAYS.includes(day) || ABROAD.includes(day) && !inIsrael(place);
}
function shabbatAt(place, now) {
  const local = sunTime(place, now);
  const date = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return restDay(place, date) && now.getTime() < sunDown(place, date, STARS) || restDay(place, date + DAY) && now.getTime() >= sunDown(place, date, -0.833) - BEFORE_SUNSET;
}
const isShabbat = (places, now = /* @__PURE__ */ new Date()) => places.some((p) => shabbatAt(p, now));
const canSendNow = (places, now = /* @__PURE__ */ new Date()) => !isShabbat(places, now) && places.every((p) => {
  const h = sunTime(p, now).getUTCHours();
  return h >= 7 && h < 21;
});
async function placesOf(entities, email) {
  const address = normEmail(email);
  const [user] = address ? await entities.User.filter({ email: address }, null, 1) : [];
  if (!user) return ANYWHERE;
  const home = ownPlace(await entities.Library.filter({ owner_email: address }));
  if (home) return [[home.lat, home.lng]];
  const { reading_nudge: nudge, reading_week: week } = user;
  const known = PLACES[!nudge?.guess && nudge?.zone || !user.zone_guess && week?.zone];
  if (known) return [known, JERUSALEM];
  let zones = zonesFor(user);
  if (!zones.length && !isPhoneOnly(address)) {
    const [link] = await entities.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) zones = zonesFor({ phone_number: link.phone });
  }
  const places = [user.zone_guess, ...zones].map((z) => PLACES[z]).filter(Boolean);
  return places.length ? [...places, JERUSALEM] : user.locale === "he" ? [JERUSALEM] : ANYWHERE;
}
async function onShabbat(entities, email, now = /* @__PURE__ */ new Date()) {
  if (!isShabbat(Object.values(PLACES), now)) return false;
  return isShabbat(await placesOf(entities, email), now);
}
const KEPT = { category: "after_shabbat", status: "held" };
const keptReminders = (entities) => entities.NotificationQueue.filter(KEPT, "created_date", 5e3);
const keepReminder = (entities, email, job, payload) => entities.NotificationQueue.create({ ...KEPT, recipient_email: normEmail(email), event_type: job, payload });
async function reminderRun(api, req, job) {
  const { only = null, at = null } = await req.json().catch(() => ({}));
  const { entities } = api.asServiceRole;
  const now = at ? new Date(at) : /* @__PURE__ */ new Date();
  const asked = /* @__PURE__ */ new Map();
  const check = async (email) => {
    if (only) return email !== only;
    if (!await onShabbat(entities, email, now)) return false;
    await keepReminder(entities, email, job, { at: now.toISOString() });
    return true;
  };
  return {
    now,
    late: !!at && now.toISOString().slice(0, 10) !== (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    skip(email) {
      const key = normEmail(email);
      if (!asked.has(key)) asked.set(key, check(key));
      return asked.get(key);
    }
  };
}
export {
  ANYWHERE,
  JERUSALEM,
  canSendNow,
  isShabbat,
  keepReminder,
  keptReminders,
  onShabbat,
  placesOf,
  reminderRun
};
