import { useSyncExternalStore } from "react";
import { api } from "@/api/client";
import { getConnections } from "@/lib/preload";

// Tiny shared store for the counts shown in the navigation (side menu, phone tab
// bar and phone header). AppShell loads them; pages update them as things change.
//   lending: borrow requests waiting for an answer
//   unread:  unread notifications
//   friends: number of friends, null until known
let state = { lending: 0, unread: 0, friends: null };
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

export async function loadNavBadges(email) {
  const load = async (key, count) => {
    try {
      setNavBadge(key, await count());
    } catch (e) {
      console.error(`Failed to load the ${key} count`, e);
    }
  };
  await Promise.all([
    load("lending", async () =>
      (await api.entities.LendingRequest.filter({ owner_email: email, status: "pending" }, "-created_date", 100)).length),
    load("unread", async () =>
      (await api.entities.Notification.filter({ recipient_email: email, read: false }, "-created_date", 50)).length),
    // Service-role fetch so case-mismatched connection emails aren't hidden
    // by RLS — matches how the Friends page loads connections.
    load("friends", async () =>
      ((await getConnections()).connections || []).length),
  ]);
}
