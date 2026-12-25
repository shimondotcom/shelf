// Dewey asking about someone's reading. It must never be annoying.
// `daily`: a check-in ("did you read today?") on days they haven't told him their page. It starts
// by itself (`auto`) two days after someone tells Dewey what they're reading, or when they ask.
// Otherwise "read for 5 minutes", only for people who asked, after a few days without reading.
// Kept on the person as users.extra.reading_nudge = { at, zone, daily, auto, guess, last, missed }:
// minutes after midnight, their time zone (`guess`: their country has several), the day of the
// last one (or the day before it may start), and how many in a row went unanswered. Someone who
// said no has { off: true }, so it never starts again by itself.
// functions/sendReadingNudges.ts sends them; server/agent/reading.js sets them.

const STEP = 30; // the job runs every half hour
const DAY = 24 * 60;
// After this many without any reading, they pause until the person reads again.
export const MOST_MISSED = 2;
const QUIET_DAYS = 3;
export const CHECK_IN_AT = 20 * 60; // 8 pm, until they choose another time
const FIRST_AFTER = 2; // days
export const NUDGE_OFF = { off: true };

// Time zones by country code. Where a country has several, people are asked for their time.
const ZONES = {
  1: ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "Pacific/Honolulu", "America/Halifax"],
  20: ["Africa/Cairo"], 27: ["Africa/Johannesburg"], 30: ["Europe/Athens"], 31: ["Europe/Amsterdam"], 32: ["Europe/Brussels"], 33: ["Europe/Paris"],
  34: ["Europe/Madrid", "Atlantic/Canary"], 39: ["Europe/Rome"], 41: ["Europe/Zurich"], 43: ["Europe/Vienna"], 44: ["Europe/London"], 45: ["Europe/Copenhagen"],
  46: ["Europe/Stockholm"], 47: ["Europe/Oslo"], 48: ["Europe/Warsaw"], 49: ["Europe/Berlin"],
  52: ["America/Mexico_City", "America/Cancun", "America/Hermosillo", "America/Tijuana"], 54: ["America/Argentina/Buenos_Aires"],
  55: ["America/Sao_Paulo", "America/Manaus", "America/Rio_Branco", "America/Noronha"], 56: ["America/Santiago"], 57: ["America/Bogota"],
  61: ["Australia/Sydney", "Australia/Brisbane", "Australia/Adelaide", "Australia/Darwin", "Australia/Perth"], 64: ["Pacific/Auckland"], 65: ["Asia/Singapore"],
  86: ["Asia/Shanghai"], 90: ["Europe/Istanbul"], 91: ["Asia/Kolkata"], 351: ["Europe/Lisbon"], 353: ["Europe/Dublin"], 852: ["Asia/Hong_Kong"],
  886: ["Asia/Taipei"], 961: ["Asia/Beirut"], 962: ["Asia/Amman"], 966: ["Asia/Riyadh"], 971: ["Asia/Dubai"], 972: ["Asia/Jerusalem"],
};
export function zonesFor(user) {
  const phone = String(user?.phone_number || "");
  const digits = phone.startsWith("+") ? phone.replace(/\D/g, "") : "";
  const code = [3, 2, 1].map((n) => digits.slice(0, n)).find((c) => c && ZONES[c]);
  return code ? ZONES[code] : [];
}

// The best guess, for which day it is; and the zone only when there's no doubt.
export const zoneOf = (user) => user?.reading_nudge?.zone || user?.zone_guess || zonesFor(user)[0] || (user?.locale === "he" ? "Asia/Jerusalem" : "UTC");
export const sureZone = (user) => (!user?.reading_nudge?.guess && user?.reading_nudge?.zone) || (!user?.zone_guess && zonesFor(user).length === 1 ? zonesFor(user)[0] : null);

// People often keep the number of another country. Someone who joins through a local group, or
// whose message comes in the night by their number but in the day where the friend who invited them
// is, is probably there too: that zone, kept as users.extra.zone_guess (joinByCode), else null.
// `near`: the zone of the group or the friend.
export function guessZone(user, near, { group = false } = {}, now = new Date()) {
  const [own] = zonesFor(user);
  if (!near || !own || zonesFor(user).includes(near)) return null;
  const awake = (zone) => minutesIn(zone, now) >= 7 * 60;
  return awake(near) ? (group || !awake(own) ? near : null) : group && !awake(own) ? near : null;
}

export const dayIn = (timeZone, now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export function minutesIn(timeZone, now) {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":");
  return Number(h) * 60 + Number(m);
}

const PM = /p\.?\s?m\b|evening|night|afternoon|בערב|בלילה|אחר הצהריים|noche|tarde|soir|apr[eè]s-midi|abend|nachts|nachmittag|noite|مساء|ليلا|شام|शाम|रात|दोपहर|晚|下午/i;
const AM = /a\.?\s?m\b|morning|בבוקר|mañana|manana|matin|morgen|früh|manhã|manha|صباح|सुबह|早上|上午/i;

// "8 pm", "20:00", "at 8:30 in the evening", "ב-8 בערב" -> minutes after midnight, or null.
// `bare`: how to read a plain "8": "evening" for a reminder, or null when it can't be told.
export function readTime(text, bare = "evening") {
  const t = String(text || "").trim();
  const m = t.length <= 40 && t.match(/^[^\d]{0,24}(\d{1,2})(?:\s*[:.h点]\s*(\d{2}))?(?!\d)[^\d]*$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h > 24 || min > 59) return null;
  const pm = PM.test(t);
  const am = AM.test(t);
  if (h <= 12 && (pm || am)) h = (h % 12) + (pm ? 12 : 0);
  else if (h >= 1 && h < 12 && !/^0/.test(m[1])) {
    if (!bare) return { either: [h * 60 + min, (h + 12) * 60 + min] };
    h += 12;
  }
  return (h % 24) * 60 + min;
}

// "Every day at 8", rather than now and then.
export const saysDaily = (text) => /every ?(?:day|night|evening|morning)|daily|each day|(?:ב)?כל (?:יום|ערב|בוקר)|cada d[ií]a|todos los d[ií]as|todos os dias|chaque (?:jour|soir|matin)|tous les (?:jours|soirs|matins)|jeden (?:tag|abend|morgen)|t[äa]glich|كل (?:يوم|مساء|صباح|ليلة)|हर (?:दिन|रोज़|शाम|रात|सुबह)|रोज़|每天|每晚/i.test(String(text || ""));

export const newNudge = (at, zone, daily, now = new Date()) => ({ at: toStep(at), zone, ...(daily ? { daily: true } : { last: dayIn(zone, now) }) });

// The check-in nobody asked for, or null when we can't tell what time it is for them: it could
// reach them in the middle of the night.
export function firstCheckIn(user, now = new Date()) {
  const zone = zoneOf(user);
  if (zone === "UTC") return null;
  const last = dayIn(zone, new Date(now.getTime() + (FIRST_AFTER - 1) * 86400000));
  return { at: CHECK_IN_AT, zone, daily: true, auto: true, ...(!sureZone(user) && user?.locale !== "he" && { guess: true }), last };
}

export const toStep = (at) => (Math.round(at / STEP) * STEP) % DAY;

// Where it's `clock` o'clock now, among the zones of their country first.
export function zoneAt(clock, user, now = new Date()) {
  const times = typeof clock === "number" ? [clock] : clock?.either || [];
  const off = (zone) => Math.min(...times.map((t) => { const d = Math.abs(minutesIn(zone, now) - t); return Math.min(d, DAY - d); }));
  const near = (zones) => zones.map((zone) => ({ zone, d: off(zone) })).filter((z) => z.d <= 15).sort((a, b) => a.d - b.d)[0]?.zone;
  return times.length ? near([user?.zone_guess, ...zonesFor(user)].filter(Boolean)) || near(Object.values(ZONES).flat()) || null : null;
}

export function timeText(at, lang) {
  const locale = { zh: "zh-CN", pt: "pt-BR" }[lang] || lang;
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(new Date(at * 60000)).replace(/\s/g, " ");
}

// The day a reminder is due for right now, or null. `lastRead` is the last day they read.
export function nudgeDay(nudge, lastRead, now = new Date()) {
  const late = (minutesIn(nudge.zone, now) - nudge.at + DAY) % DAY;
  if (late >= STEP * 2) return null;
  // Late ones just past midnight belong to the day before.
  const day = dayIn(nudge.zone, new Date(now.getTime() - late * 60000));
  const gap = nudge.daily ? 1 : QUIET_DAYS;
  const soon = (since) => since && (Date.parse(day) - Date.parse(since)) / 86400000 < gap;
  if (soon(nudge.last) || soon(lastRead)) return null;
  return missedSince(nudge, lastRead) >= MOST_MISSED ? null : day;
}
// The weekly summary goes out at 6 pm on Sunday, in their own time zone. Kept on the person as
// users.extra.reading_week = { zone }. Returns that Sunday while it's due, else null.
const WEEK_AT = 18 * 60;
export const weekTime = (lang) => timeText(WEEK_AT, lang);
export function weekDay(zone, now = new Date()) {
  const day = dayIn(zone, now);
  const late = minutesIn(zone, now) - WEEK_AT;
  return new Date(`${day}T00:00:00Z`).getUTCDay() === 0 && late >= 0 && late < STEP * 2 ? day : null;
}

export const missedSince = (nudge, lastRead) => (nudge.last && lastRead && lastRead >= nudge.last ? 0 : nudge.missed || 0);
