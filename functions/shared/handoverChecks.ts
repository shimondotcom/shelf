// "Did you get the book?": people forget to say that a book changed hands, so Dewey asks, gently
// (Shimon, December 2026). When, and whom:
//   left for pickup    the borrower, the day after
//   a meeting agreed   the lender, the day after it, or after 3 days when the text names no day
//   nothing agreed     the lender, after 3 days
// Nobody answered: the other one, 3 days later, or a week after a "not yet". Then never again, so
// each of them gets at most one question about a book, and none once either has said it.
//
// Kept on the request (in extra) as handover_checks = { lender, borrower, not_yet }: when each was
// asked, and when one of them said not yet. Used by sendHandoverChecks.
const DAY = 24 * 60 * 60 * 1000;
export const WAIT_DAYS = 3;
export const AFTER_NOT_YET_DAYS = 7;
const TOO_OLD_DAYS = 45; // after that it's not going to happen, or it did long ago

// Whole days by the calendar (UTC): the job never runs at exactly the same second.
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);

const LOCALES = ["en", "he", "ar", "es", "fr", "de", "hi", "pt-BR", "zh"];
const SUNDAY = Date.UTC(2023, 0, 1);
// [weekday (0 is Sunday), how it's written], in all of Shelf's languages
const WEEKDAYS = LOCALES.flatMap((locale) => [0, 1, 2, 3, 4, 5, 6].map((d) => {
  const name = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(SUNDAY + d * DAY).toLowerCase().replace("-feira", "");
  return [d, locale === "zh" ? new RegExp(`(?:星期|周|週|礼拜)${name.at(-1)}`) : new RegExp(`${locale === "he" ? "" : "(?<!\\p{L})"}${name}(?!\\p{L})`, "u")];
}));
const HEBREW_SHORT = /(?<!\p{L})ב?(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?!\p{L})/gu;
const word = (w) => new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "iu");
const IN_DAYS = [
  [2, word("day after tomorrow|מחרתיים|pasado mañana|après-demain|übermorgen|depois de amanhã|بعد غد|परसों")], [2, /后天/],
  [1, word("tomorrow|מחר|mañana|demain|morgen|amanhã|غدا|غدًا|कल")], [1, /明天/],
  [0, word("today|tonight|היום|הערב|hoy|esta noche|aujourd'hui|ce soir|heute|hoje|اليوم|الليلة|आज")], [0, /今天|今晚/],
];

// The day (as a day number) a text like "Sunday at 6, at the café" means, written at `at`, or null.
export function meetingDay(text, at) {
  const said = String(text || "").toLowerCase();
  const from = dayNumber(at);
  const today = new Date(at).getUTCDay();
  const days = WEEKDAYS.filter(([, name]) => name.test(said)).map(([d]) => d);
  for (const [, name] of said.matchAll(HEBREW_SHORT)) days.push(["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"].indexOf(name));
  if (days.length) return from + Math.max(...days.map((d) => (d - today + 7) % 7));
  const near = IN_DAYS.find(([, words]) => words.test(said));
  return near ? from + near[0] : null;
}

// Who to ask about this approved request today: "lender", "borrower" or null.
export function checkDue(request, now = new Date()) {
  const plan = request.handover;
  const checks = request.handover_checks || {};
  const today = dayNumber(now);
  const approved = dayNumber(request.approved_at || request.updated_date);
  if (today - Math.max(approved, plan ? dayNumber(plan.at) : 0) > TOO_OLD_DAYS) return null;

  const pickup = plan?.how === "pickup";
  const meeting = plan?.how === "meet" && plan.agreed ? meetingDay(plan.text, plan.at) : null;
  // A photo of the spot, sent later, is news too.
  const left = pickup ? dayNumber(plan.photo_at > plan.at ? plan.photo_at : plan.at) : 0;
  const from = pickup ? left + 1 : meeting !== null ? meeting + 1 : (plan ? dayNumber(plan.at) : approved) + WAIT_DAYS;
  if (today < from) return null;

  const [first, second] = pickup ? ["borrower", "lender"] : ["lender", "borrower"];
  if (!checks.lender && !checks.borrower) return first;
  if (checks.lender && checks.borrower) return null;
  const again = checks.not_yet ? dayNumber(checks.not_yet) + AFTER_NOT_YET_DAYS : dayNumber(checks.lender || checks.borrower) + WAIT_DAYS;
  return today < again ? null : checks[first] ? second : first;
}

// A plain "yes" or "not yet" is then about this book (server/agent/handover.js), unless Dewey is
// already waiting for an answer about something else.
export async function expectAnswer(api, user, hand) {
  const { User } = api.asServiceRole.entities;
  const { agent_state: state = {} } = await User.get(user.id);
  const busy = state?.offer || state?.task || state?.pending?.length || (state?.hand && Date.now() - state.hand.at < 2 * 60 * 60 * 1000);
  if (!busy) await User.update(user.id, { agent_state: { ...state, hand } });
}
