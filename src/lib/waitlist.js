import { isInviteOnly, isWaiting } from "@/lib/inviteOnly";

// The same INVITE_ONLY_SINCE the server reads, put in at build time (vite.config.js).
const SINCE = import.meta.env.VITE_INVITE_ONLY_SINCE;

export const inviteOnly = () => isInviteOnly(SINCE);
export const onWaitlist = (user) => isWaiting(user, SINCE);
