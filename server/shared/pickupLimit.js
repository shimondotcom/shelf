import { meetingDay } from "./handoverChecks.js";
const DAY = 24 * 60 * 60 * 1e3;
const PICKUP_DAYS = 3;
const WARN_DAYS = 2;
const UNWARNED_DAYS = 5;
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY);
function clock(request) {
  const plan = request.handover;
  const checks = request.handover_checks || {};
  if (request.status !== "approved" || plan?.how !== "pickup" || checks.paused || checks.courier_wanted) return null;
  const left = plan.photo_at > plan.at ? plan.photo_at : plan.at;
  const still = checks.still > left ? checks.still : null;
  return {
    still,
    from: still ? dayNumber(still) : Math.max(dayNumber(left), meetingDay(plan.text, plan.at) ?? 0),
    warned: checks.warned > left ? checks.warned : null
  };
}
function keptUntil(request) {
  const c = clock(request);
  return c && new Date((c.from + PICKUP_DAYS) * DAY);
}
const wasWarned = (request) => !!clock(request)?.warned && !clock(request).still;
const daysLeftOut = (request, now = /* @__PURE__ */ new Date()) => {
  const c = clock(request);
  return c ? dayNumber(now) - c.from : 0;
};
const mayWarn = (request, now = /* @__PURE__ */ new Date()) => {
  const c = clock(request);
  return !!c && !c.still && !c.warned && daysLeftOut(request, now) >= WARN_DAYS;
};
function pickupStep(request, now = /* @__PURE__ */ new Date()) {
  const c = clock(request);
  if (!c) return null;
  const days = dayNumber(now) - c.from;
  if (days >= UNWARNED_DAYS || days >= PICKUP_DAYS && (c.still || c.warned && dayNumber(now) > dayNumber(c.warned))) return "cancel";
  return mayWarn(request, now) ? "warn" : null;
}
const LATE_DAYS = 30;
const expiredPickup = (request, now = Date.now()) => request.status === "cancelled" && !!request.not_picked_up && now - new Date(request.not_picked_up).getTime() < LATE_DAYS * DAY;
export {
  PICKUP_DAYS,
  daysLeftOut,
  expiredPickup,
  keptUntil,
  mayWarn,
  pickupStep,
  wasWarned
};
