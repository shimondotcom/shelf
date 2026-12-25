// No reminders on Shabbat and the major Jewish holidays, the ones when work isn't done. Below,
// "Shabbat" means both. Every job that writes to people on its own schedule asks here first,
// for each person, by the sun where they are. Messages about something another person just did
// (a borrow request, an answer) and Dewey's replies aren't reminders and go out as always.
//
// A job that looks at what's still open (unanswered requests, wishes) just leaves the person out,
// and its next run finds them again: onShabbat(). One tied to a day (a book due in 2 days) would
// lose it, so it is kept in notification_queue and sent when Shabbat is over: reminderRun(),
// sendAfterShabbat.
import { normEmail } from "./groups.ts";
import { ownPlace } from "./area.ts";
import { isPhoneOnly } from "./whatsapp.ts";
import { zonesFor } from "./nudges.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const BEFORE_SUNSET = 40 * 60 * 1000; // candle lighting in Jerusalem, the earliest custom
const STARS = -8.5; // degrees of the sun below the horizon when three stars are out

// [latitude, longitude] for the time zones in nudges.ts.
const PLACES = {
  "America/New_York": [40.7, -74], "America/Chicago": [41.9, -87.6], "America/Denver": [39.7, -105], "America/Los_Angeles": [34.1, -118.2],
  "America/Phoenix": [33.4, -112.1], "America/Anchorage": [61.2, -149.9], "Pacific/Honolulu": [21.3, -157.9], "America/Halifax": [44.6, -63.6],
  "Africa/Cairo": [30, 31.2], "Africa/Johannesburg": [-26.2, 28], "Europe/Athens": [38, 23.7], "Europe/Amsterdam": [52.4, 4.9], "Europe/Brussels": [50.8, 4.4],
  "Europe/Paris": [48.9, 2.4], "Europe/Madrid": [40.4, -3.7], "Atlantic/Canary": [28.1, -15.4], "Europe/Rome": [41.9, 12.5], "Europe/Zurich": [47.4, 8.5],
  "Europe/Vienna": [48.2, 16.4], "Europe/London": [51.5, -0.1], "Europe/Copenhagen": [55.7, 12.6], "Europe/Stockholm": [59.3, 18.1], "Europe/Oslo": [59.9, 10.8],
  "Europe/Warsaw": [52.2, 21], "Europe/Berlin": [52.5, 13.4], "America/Mexico_City": [19.4, -99.1], "America/Cancun": [21.2, -86.9],
  "America/Hermosillo": [29.1, -111], "America/Tijuana": [32.5, -117], "America/Argentina/Buenos_Aires": [-34.6, -58.4], "America/Sao_Paulo": [-23.6, -46.6],
  "America/Manaus": [-3.1, -60], "America/Rio_Branco": [-10, -67.8], "America/Noronha": [-3.9, -32.4], "America/Santiago": [-33.4, -70.7], "America/Bogota": [4.7, -74.1],
  "Australia/Sydney": [-33.9, 151.2], "Australia/Brisbane": [-27.5, 153], "Australia/Adelaide": [-34.9, 138.6], "Australia/Darwin": [-12.5, 130.8], "Australia/Perth": [-32, 115.9],
  "Pacific/Auckland": [-36.8, 174.8], "Asia/Singapore": [1.4, 103.8], "Asia/Shanghai": [31.2, 121.5], "Europe/Istanbul": [41, 29], "Asia/Kolkata": [19.1, 72.9],
  "Europe/Lisbon": [38.7, -9.1], "Europe/Dublin": [53.3, -6.3], "Asia/Hong_Kong": [22.3, 114.2], "Asia/Taipei": [25, 121.5], "Asia/Beirut": [33.9, 35.5],
  "Asia/Amman": [31.9, 35.9], "Asia/Riyadh": [24.7, 46.7], "Asia/Dubai": [25.2, 55.3], "Asia/Jerusalem": [31.8, 35.2],
};
export const JERUSALEM = PLACES["Asia/Jerusalem"];
// When nothing says where someone is: Shabbat from when it starts in Israel until it ends in California.
export const ANYWHERE = [JERUSALEM, PLACES["America/New_York"], PLACES["America/Los_Angeles"]];

const sin = (d) => Math.sin((d * Math.PI) / 180);
const cos = (d) => Math.cos((d * Math.PI) / 180);

// When the sun goes down to `altitude` on a date (midnight UTC, in ms) at a place. Far north it may
// never get there; then it's midnight there, or noon when the sun doesn't rise.
function sunDown([lat, lng], date, altitude) {
  const noon = date + 12 * HOUR - (lng / 15) * HOUR;
  const n = (noon - Date.UTC(2000, 0, 1, 12)) / DAY;
  const m = 357.5291 + 0.98560028 * n;
  const l = m + 1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m) + 282.9372;
  const transit = noon + (0.0053 * sin(m) - 0.0069 * sin(2 * l)) * DAY;
  const sinDec = sin(l) * sin(23.44);
  const c = (sin(altitude) - sin(lat) * sinDec) / (cos(lat) * Math.sqrt(1 - sinDec ** 2));
  return transit + (Math.acos(Math.max(-1, Math.min(1, c))) / (2 * Math.PI)) * DAY;
}

const sunTime = ([, lng], now) => new Date(now.getTime() + (lng / 15) * HOUR);

// Rosh Hashanah, Yom Kippur, Sukkot, Shemini Atzeret, Pesach (first and last day), Shavuot, and the
// extra days kept outside Israel. Not the days in between, Chanukah or Purim.
const HOLIDAYS = ["1 Tishri", "2 Tishri", "10 Tishri", "15 Tishri", "22 Tishri", "15 Nisan", "21 Nisan", "6 Sivan"];
const ABROAD = ["16 Tishri", "23 Tishri", "16 Nisan", "22 Nisan", "7 Sivan"];
const hebrew = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "UTC", day: "numeric", month: "long" });
const inIsrael = ([lat, lng]) => lat > 29.4 && lat < 33.4 && lng > 34.2 && lng < 35.9;

// Whether the day itself, not the evening before, is Shabbat or a holiday. `date`: midnight UTC, in ms.
function restDay(place, date) {
  if (new Date(date).getUTCDay() === 6) return true;
  const day = hebrew.format(date);
  return HOLIDAYS.includes(day) || (ABROAD.includes(day) && !inIsrael(place));
}

function shabbatAt(place, now) {
  const local = sunTime(place, now);
  const date = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return (restDay(place, date) && now.getTime() < sunDown(place, date, STARS))
    || (restDay(place, date + DAY) && now.getTime() >= sunDown(place, date, -0.833) - BEFORE_SUNSET);
}
export const isShabbat = (places, now = new Date()) => places.some((p) => shabbatAt(p, now));

// Kept reminders go out when it's over, but not in the middle of the night.
export const canSendNow = (places, now = new Date()) =>
  !isShabbat(places, now) && places.every((p) => { const h = sunTime(p, now).getUTCHours(); return h >= 7 && h < 21; });

// Where someone may be: where their books are, else what their phone number or language says.
// Several places when that isn't certain. A number, and the time zone we took from it, only says
// where someone got it: many people in Israel have a foreign one, so Israel always counts too.
export async function placesOf(entities, email) {
  const address = normEmail(email);
  const [user] = address ? await entities.User.filter({ email: address }, null, 1) : [];
  if (!user) return ANYWHERE;
  const home = ownPlace(await entities.Library.filter({ owner_email: address }));
  if (home) return [[home.lat, home.lng]];
  const { reading_nudge: nudge, reading_week: week } = user;
  const known = PLACES[(!nudge?.guess && nudge?.zone) || (!user.zone_guess && week?.zone)];
  if (known) return [known, JERUSALEM];
  let zones = zonesFor(user);
  if (!zones.length && !isPhoneOnly(address)) {
    const [link] = await entities.WhatsappLink.filter({ user_id: user.id }, null, 1);
    if (link) zones = zonesFor({ phone_number: link.phone });
  }
  const places = [user.zone_guess, ...zones].map((z) => PLACES[z]).filter(Boolean);
  return places.length ? [...places, JERUSALEM] : user.locale === "he" ? [JERUSALEM] : ANYWHERE;
}

export async function onShabbat(entities, email, now = new Date()) {
  // Most days nobody needs looking up.
  if (!isShabbat(Object.values(PLACES), now)) return false;
  return isShabbat(await placesOf(entities, email), now);
}

const KEPT = { category: "after_shabbat", status: "held" };
export const keptReminders = (entities) => entities.NotificationQueue.filter(KEPT, "created_date", 5000);
export const keepReminder = (entities, email, job, payload) =>
  entities.NotificationQueue.create({ ...KEPT, recipient_email: normEmail(email), event_type: job, payload });

// For a job whose reminders belong to a day. `now` is the time to work with: when sendAfterShabbat
// runs it again for one person, that's the moment it was held. `late`: that day (UTC) has passed,
// so words like "today" and "in 2 days" are wrong. skip(email) is asked right before writing to
// someone, and keeps the reminder when it's Shabbat for them.
export async function reminderRun(api, req, job) {
  const { only = null, at = null } = await req.json().catch(() => ({}));
  const { entities } = api.asServiceRole;
  const now = at ? new Date(at) : new Date();
  const asked = new Map();
  const check = async (email) => {
    if (only) return email !== only;
    if (!(await onShabbat(entities, email, now))) return false;
    await keepReminder(entities, email, job, { at: now.toISOString() });
    return true;
  };
  return {
    now,
    late: !!at && now.toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10),
    skip(email) {
      const key = normEmail(email);
      if (!asked.has(key)) asked.set(key, check(key));
      return asked.get(key);
    },
  };
}
