// The rule behind invite-only Shelf, shared by the browser and the server
// (functions/shared/inviteOnly.ts has the rest).
//
// The switch is INVITE_ONLY_SINCE, the moment it starts, such as 2027-01-10T08:00:00Z.
// Empty means off. Everyone who joined before that moment stays; after it, new people need
// to be let in (`let_in_at`) by a friend's invite, a group or an admin. Until then they're
// on the waitlist.
export const INVITES = 10;

const startOf = (since) => (/^\d{4}-\d\d-\d\d/.test(since || "") ? Date.parse(since) : NaN);

export const isInviteOnly = (since, now = Date.now()) => startOf(since) <= now;

export const isWaiting = (user, since, now = Date.now()) =>
  !!user && isInviteOnly(since, now) && user.role !== "admin" && !user.let_in_at && !(Date.parse(user.created_date) < startOf(since));
