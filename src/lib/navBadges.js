import { useSyncExternalStore } from "react";

// Tiny shared store so pages (e.g. Dashboard) can publish counts that the
// global MobileTabBar shows as badges.
let state = { lending: 0 };
const listeners = new Set();

export function setNavBadge(key, value) {
  if (state[key] === value) return;
  state = { ...state, [key]: value };
  listeners.forEach((l) => l());
}

export function useNavBadges() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
  );
}
