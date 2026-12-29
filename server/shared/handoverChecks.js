const DAY = 24 * 60 * 60 * 1e3;
const WAIT_DAYS = 3;
const AFTER_NOT_YET_DAYS = 7;
const TOO_OLD_DAYS = 45;
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);
const LOCALES = ["en", "he", "ar", "es", "fr", "de", "hi", "pt-BR", "zh"];
const SUNDAY = Date.UTC(2023, 0, 1);
const WEEKDAYS = LOCALES.flatMap((locale) => [0, 1, 2, 3, 4, 5, 6].map((d) => {
  const name = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(SUNDAY + d * DAY).toLowerCase().replace("-feira", "");
  return [d, locale === "zh" ? new RegExp(`(?:\u661F\u671F|\u5468|\u9031|\u793C\u62DC)${name.at(-1)}`) : new RegExp(`${locale === "he" ? "" : "(?<!\\p{L})"}${name}(?!\\p{L})`, "u")];
}));
const HEBREW_SHORT = new RegExp("(?<!\\p{L})\u05D1?(\u05E8\u05D0\u05E9\u05D5\u05DF|\u05E9\u05E0\u05D9|\u05E9\u05DC\u05D9\u05E9\u05D9|\u05E8\u05D1\u05D9\u05E2\u05D9|\u05D7\u05DE\u05D9\u05E9\u05D9|\u05E9\u05D9\u05E9\u05D9|\u05E9\u05D1\u05EA)(?!\\p{L})", "gu");
const word = (w) => new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu");
const IN_DAYS = [
  [2, word("day after tomorrow|\u05DE\u05D7\u05E8\u05EA\u05D9\u05D9\u05DD|pasado ma\xF1ana|apr\xE8s-demain|\xFCbermorgen|depois de amanh\xE3|\u0628\u0639\u062F \u063A\u062F|\u092A\u0930\u0938\u094B\u0902")],
  [2, /后天/],
  [1, word("tomorrow|\u05DE\u05D7\u05E8|ma\xF1ana|demain|morgen|amanh\xE3|\u063A\u062F\u0627|\u063A\u062F\u064B\u0627|\u0915\u0932")],
  [1, /明天/],
  [0, word("today|tonight|\u05D4\u05D9\u05D5\u05DD|\u05D4\u05E2\u05E8\u05D1|hoy|esta noche|aujourd'hui|ce soir|heute|hoje|\u0627\u0644\u064A\u0648\u0645|\u0627\u0644\u0644\u064A\u0644\u0629|\u0906\u091C")],
  [0, /今天|今晚/]
];
function meetingDay(text, at) {
  const said = String(text || "").toLowerCase();
  const from = dayNumber(at);
  const today = new Date(at).getUTCDay();
  const days = WEEKDAYS.filter(([, name]) => name.test(said)).map(([d]) => d);
  for (const [, name] of said.matchAll(HEBREW_SHORT)) days.push(["\u05E8\u05D0\u05E9\u05D5\u05DF", "\u05E9\u05E0\u05D9", "\u05E9\u05DC\u05D9\u05E9\u05D9", "\u05E8\u05D1\u05D9\u05E2\u05D9", "\u05D7\u05DE\u05D9\u05E9\u05D9", "\u05E9\u05D9\u05E9\u05D9", "\u05E9\u05D1\u05EA"].indexOf(name));
  if (days.length) return from + Math.max(...days.map((d) => (d - today + 7) % 7));
  const near = IN_DAYS.find(([, words]) => words.test(said));
  return near ? from + near[0] : null;
}
function checkDue(request, now = /* @__PURE__ */ new Date()) {
  const plan = request.handover;
  const checks = request.handover_checks || {};
  const today = dayNumber(now);
  const approved = dayNumber(request.approved_at || request.updated_date);
  if (today - Math.max(approved, plan ? dayNumber(plan.at) : 0) > TOO_OLD_DAYS) return null;
  const pickup = plan?.how === "pickup";
  const meeting = plan?.how === "meet" && plan.agreed ? meetingDay(plan.text, plan.at) : null;
  const left = pickup ? dayNumber(plan.photo_at > plan.at ? plan.photo_at : plan.at) : 0;
  const from = pickup ? left + 1 : meeting !== null ? meeting + 1 : (plan ? dayNumber(plan.at) : approved) + WAIT_DAYS;
  if (today < from) return null;
  const [first, second] = pickup ? ["borrower", "lender"] : ["lender", "borrower"];
  if (!checks.lender && !checks.borrower) return first;
  if (checks.lender && checks.borrower) return null;
  const again = checks.not_yet ? dayNumber(checks.not_yet) + AFTER_NOT_YET_DAYS : dayNumber(checks.lender || checks.borrower) + WAIT_DAYS;
  return today < again ? null : checks[first] ? second : first;
}
async function expectAnswer(api, user, hand) {
  const { User } = api.asServiceRole.entities;
  const { agent_state: state = {} } = await User.get(user.id);
  const busy = state?.offer || state?.task || state?.pending?.length || state?.hand && Date.now() - state.hand.at < 2 * 60 * 60 * 1e3;
  if (!busy) await User.update(user.id, { agent_state: { ...state, hand } });
}
export {
  AFTER_NOT_YET_DAYS,
  WAIT_DAYS,
  checkDue,
  expectAnswer,
  meetingDay
};
