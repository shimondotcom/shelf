// A book left out for someone doesn't wait forever (Shimon, December 2026). Two days after the
// lender said where it is, the borrower hears that the request will be cancelled; a day later,
// still without a word from them, it is, and both are told. "I still want it" gives them three
// more days, once for every time they say so. Used by sendHandoverChecks and arrangeHandover;
// the messages are in pickupNotices.ts.
//
// On the request, in handover_checks: warned (when they were told), still (when they last said
// they still want it), paused (set by hand: this one is left alone).
import { meetingDay } from "./handoverChecks.ts";

const DAY = 24 * 60 * 60 * 1000;
export const PICKUP_DAYS = 3;
const WARN_DAYS = 2;
const UNWARNED_DAYS = 5; // the warning couldn't be sent, so it waits a little longer
const dayNumber = (date) => Math.floor(new Date(date).getTime() / DAY); // whole days, as in handoverChecks.ts

// The day the clock started, or null when there is none: no book left out, or a courier is coming.
function clock(request) {
  const plan = request.handover;
  const checks = request.handover_checks || {};
  if (request.status !== "approved" || plan?.how !== "pickup" || checks.paused || checks.courier_wanted) return null;
  // A photo of the spot, sent later, is news too.
  const left = plan.photo_at > plan.at ? plan.photo_at : plan.at;
  const still = checks.still > left ? checks.still : null;
  return {
    still,
    from: still ? dayNumber(still) : Math.max(dayNumber(left), meetingDay(plan.text, plan.at) ?? 0),
    warned: checks.warned > left ? checks.warned : null,
  };
}

// The day it ends unless they come or answer, as a date, or null.
export function keptUntil(request) {
  const c = clock(request);
  return c && new Date((c.from + PICKUP_DAYS) * DAY);
}

// Whether they've already been told, or have asked for more time.
export const wasWarned = (request) => !!clock(request)?.warned && !clock(request).still;
export const daysLeftOut = (request, now = new Date()) => { const c = clock(request); return c ? dayNumber(now) - c.from : 0; };
export const mayWarn = (request, now = new Date()) => { const c = clock(request); return !!c && !c.still && !c.warned && daysLeftOut(request, now) >= WARN_DAYS; };

// What to do today: "warn", "cancel" or null.
export function pickupStep(request, now = new Date()) {
  const c = clock(request);
  if (!c) return null;
  const days = dayNumber(now) - c.from;
  if (days >= UNWARNED_DAYS || (days >= PICKUP_DAYS && (c.still || (c.warned && dayNumber(now) > dayNumber(c.warned))))) return "cancel";
  return mayWarn(request, now) ? "warn" : null;
}

// Cancelled that way, their book may have been on its way: for a month either can still say so.
const LATE_DAYS = 30;
export const expiredPickup = (request, now = Date.now()) =>
  request.status === "cancelled" && !!request.not_picked_up && now - new Date(request.not_picked_up).getTime() < LATE_DAYS * DAY;
