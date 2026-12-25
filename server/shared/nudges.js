const STEP = 30;
const DAY = 24 * 60;
const MOST_MISSED = 2;
const QUIET_DAYS = 3;
const CHECK_IN_AT = 20 * 60;
const FIRST_AFTER = 2;
const NUDGE_OFF = { off: true };
const ZONES = {
  1: ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "Pacific/Honolulu", "America/Halifax"],
  20: ["Africa/Cairo"],
  27: ["Africa/Johannesburg"],
  30: ["Europe/Athens"],
  31: ["Europe/Amsterdam"],
  32: ["Europe/Brussels"],
  33: ["Europe/Paris"],
  34: ["Europe/Madrid", "Atlantic/Canary"],
  39: ["Europe/Rome"],
  41: ["Europe/Zurich"],
  43: ["Europe/Vienna"],
  44: ["Europe/London"],
  45: ["Europe/Copenhagen"],
  46: ["Europe/Stockholm"],
  47: ["Europe/Oslo"],
  48: ["Europe/Warsaw"],
  49: ["Europe/Berlin"],
  52: ["America/Mexico_City", "America/Cancun", "America/Hermosillo", "America/Tijuana"],
  54: ["America/Argentina/Buenos_Aires"],
  55: ["America/Sao_Paulo", "America/Manaus", "America/Rio_Branco", "America/Noronha"],
  56: ["America/Santiago"],
  57: ["America/Bogota"],
  61: ["Australia/Sydney", "Australia/Brisbane", "Australia/Adelaide", "Australia/Darwin", "Australia/Perth"],
  64: ["Pacific/Auckland"],
  65: ["Asia/Singapore"],
  86: ["Asia/Shanghai"],
  90: ["Europe/Istanbul"],
  91: ["Asia/Kolkata"],
  351: ["Europe/Lisbon"],
  353: ["Europe/Dublin"],
  852: ["Asia/Hong_Kong"],
  886: ["Asia/Taipei"],
  961: ["Asia/Beirut"],
  962: ["Asia/Amman"],
  966: ["Asia/Riyadh"],
  971: ["Asia/Dubai"],
  972: ["Asia/Jerusalem"]
};
function zonesFor(user) {
  const phone = String(user?.phone_number || "");
  const digits = phone.startsWith("+") ? phone.replace(/\D/g, "") : "";
  const code = [3, 2, 1].map((n) => digits.slice(0, n)).find((c) => c && ZONES[c]);
  return code ? ZONES[code] : [];
}
const zoneOf = (user) => user?.reading_nudge?.zone || user?.zone_guess || zonesFor(user)[0] || (user?.locale === "he" ? "Asia/Jerusalem" : "UTC");
const sureZone = (user) => !user?.reading_nudge?.guess && user?.reading_nudge?.zone || (!user?.zone_guess && zonesFor(user).length === 1 ? zonesFor(user)[0] : null);
function guessZone(user, near, { group = false } = {}, now = /* @__PURE__ */ new Date()) {
  const [own] = zonesFor(user);
  if (!near || !own || zonesFor(user).includes(near)) return null;
  const awake = (zone) => minutesIn(zone, now) >= 7 * 60;
  return awake(near) ? group || !awake(own) ? near : null : group && !awake(own) ? near : null;
}
const dayIn = (timeZone, now = /* @__PURE__ */ new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
function minutesIn(timeZone, now) {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":");
  return Number(h) * 60 + Number(m);
}
const PM = /p\.?\s?m\b|evening|night|afternoon|בערב|בלילה|אחר הצהריים|noche|tarde|soir|apr[eè]s-midi|abend|nachts|nachmittag|noite|مساء|ليلا|شام|शाम|रात|दोपहर|晚|下午/i;
const AM = /a\.?\s?m\b|morning|בבוקר|mañana|manana|matin|morgen|früh|manhã|manha|صباح|सुबह|早上|上午/i;
function readTime(text, bare = "evening") {
  const t = String(text || "").trim();
  const m = t.length <= 40 && t.match(/^[^\d]{0,24}(\d{1,2})(?:\s*[:.h点]\s*(\d{2}))?(?!\d)[^\d]*$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h > 24 || min > 59) return null;
  const pm = PM.test(t);
  const am = AM.test(t);
  if (h <= 12 && (pm || am)) h = h % 12 + (pm ? 12 : 0);
  else if (h >= 1 && h < 12 && !/^0/.test(m[1])) {
    if (!bare) return { either: [h * 60 + min, (h + 12) * 60 + min] };
    h += 12;
  }
  return h % 24 * 60 + min;
}
const saysDaily = (text) => /every ?(?:day|night|evening|morning)|daily|each day|(?:ב)?כל (?:יום|ערב|בוקר)|cada d[ií]a|todos los d[ií]as|todos os dias|chaque (?:jour|soir|matin)|tous les (?:jours|soirs|matins)|jeden (?:tag|abend|morgen)|t[äa]glich|كل (?:يوم|مساء|صباح|ليلة)|हर (?:दिन|रोज़|शाम|रात|सुबह)|रोज़|每天|每晚/i.test(String(text || ""));
const newNudge = (at, zone, daily, now = /* @__PURE__ */ new Date()) => ({ at: toStep(at), zone, ...daily ? { daily: true } : { last: dayIn(zone, now) } });
function firstCheckIn(user, now = /* @__PURE__ */ new Date()) {
  const zone = zoneOf(user);
  if (zone === "UTC") return null;
  const last = dayIn(zone, new Date(now.getTime() + (FIRST_AFTER - 1) * 864e5));
  return { at: CHECK_IN_AT, zone, daily: true, auto: true, ...!sureZone(user) && user?.locale !== "he" && { guess: true }, last };
}
const toStep = (at) => Math.round(at / STEP) * STEP % DAY;
function zoneAt(clock, user, now = /* @__PURE__ */ new Date()) {
  const times = typeof clock === "number" ? [clock] : clock?.either || [];
  const off = (zone) => Math.min(...times.map((t) => {
    const d = Math.abs(minutesIn(zone, now) - t);
    return Math.min(d, DAY - d);
  }));
  const near = (zones) => zones.map((zone) => ({ zone, d: off(zone) })).filter((z) => z.d <= 15).sort((a, b) => a.d - b.d)[0]?.zone;
  return times.length ? near([user?.zone_guess, ...zonesFor(user)].filter(Boolean)) || near(Object.values(ZONES).flat()) || null : null;
}
function timeText(at, lang) {
  const locale = { zh: "zh-CN", pt: "pt-BR" }[lang] || lang;
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(new Date(at * 6e4)).replace(/\s/g, " ");
}
function nudgeDay(nudge, lastRead, now = /* @__PURE__ */ new Date()) {
  const late = (minutesIn(nudge.zone, now) - nudge.at + DAY) % DAY;
  if (late >= STEP * 2) return null;
  const day = dayIn(nudge.zone, new Date(now.getTime() - late * 6e4));
  const gap = nudge.daily ? 1 : QUIET_DAYS;
  const soon = (since) => since && (Date.parse(day) - Date.parse(since)) / 864e5 < gap;
  if (soon(nudge.last) || soon(lastRead)) return null;
  return missedSince(nudge, lastRead) >= MOST_MISSED ? null : day;
}
const WEEK_AT = 18 * 60;
const weekTime = (lang) => timeText(WEEK_AT, lang);
function weekDay(zone, now = /* @__PURE__ */ new Date()) {
  const day = dayIn(zone, now);
  const late = minutesIn(zone, now) - WEEK_AT;
  return (/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).getUTCDay() === 0 && late >= 0 && late < STEP * 2 ? day : null;
}
const missedSince = (nudge, lastRead) => nudge.last && lastRead && lastRead >= nudge.last ? 0 : nudge.missed || 0;
export {
  CHECK_IN_AT,
  MOST_MISSED,
  NUDGE_OFF,
  dayIn,
  firstCheckIn,
  guessZone,
  minutesIn,
  missedSince,
  newNudge,
  nudgeDay,
  readTime,
  saysDaily,
  sureZone,
  timeText,
  toStep,
  weekDay,
  weekTime,
  zoneAt,
  zoneOf,
  zonesFor
};
