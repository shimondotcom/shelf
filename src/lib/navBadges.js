import { useSyncExternalStore } from "react";
import { api } from "@/api/client";
import { daysUntilDue } from "@/lib/loanDates";
import { openRequests } from "@/lib/openRequests";
import { getBorrowed, getConnections } from "@/lib/preload";
import { mayShow, shelfEmails } from "@/lib/sharedShelf";
import { t, tn } from "@/i18n";

// Tiny shared store for the counts shown in the navigation (side menu, phone tab
// bar and phone header). AppShell loads them; pages update them as things change.
//   requests: borrow requests that still need you (openRequests.js), null until known
//   lateLent, lateBorrowed: loans past their due date, yours to others and theirs to you
//   unread:  notifications since they last opened the bell
//   friends: number of friends, null until known
let state = { requests: null, lateLent: 0, lateBorrowed: 0, unread: 0, friends: null };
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

const late = (books) => books.filter((b) => b.due_date && daysUntilDue(b.due_date) < 0).length;

// `books` are the ones on your shelf, whatever their status.
export const countLate = (books) => setNavBadge("lateLent", late(books.filter((b) => b.status === "checked_out")));

// Goes up when an answer changes the requests here, so a load that started before it doesn't undo it.
let answers = 0;
export function setRequests(change) {
  answers++;
  setNavBadge("requests", change(state.requests || []));
}

export async function loadRequests(user) {
  const before = answers;
  try {
    const rows = await api.entities.LendingRequest.filter({ owner_email: { $in: shelfEmails(user) }, status: { $in: ["pending", "approved"] } }, "-created_date", 100);
    const books = rows.filter((r) => r.status === "approved").map((r) => r.book_id);
    const loans = books.length ? await api.entities.LendingHistory.filter({ book_id: { $in: books } }, "-created_date", 200) : [];
    if (answers === before) setNavBadge("requests", openRequests(rows, loans, user.email));
  } catch (e) {
    console.error("Failed to load borrow requests", e);
    if (!state.requests) setNavBadge("requests", []);
  }
}

const overdueCount = ({ lateLent, lateBorrowed }) => lateLent + lateBorrowed;
export const lateText = (count) => (count > 0 ? tn(count, "{count} book overdue", "{count} books overdue") : undefined);
export const overdueText = (badges) => lateText(overdueCount(badges));

// What still needs you in Lending: open borrow requests and late loans.
const openCount = (badges) => (badges.requests?.length || 0) + overdueCount(badges);

// The number on the bell: only what's new. What still needs them is listed under it, and counted
// on Lending, so opening the bell always clears its number.
export const bellCount = (badges) => badges.unread;

// People were told in December 2026 that anyone could join their group. That isn't true any more.
const current = (list) => list.filter((n) => n.type !== "group_public");

// A count that started before the bell was opened, or while that is still being saved, would bring
// the old number back, so it's left out.
let looks = 0;
let saving = 0;
async function loadUnread(email) {
  const before = saving ? -1 : looks;
  const unread = await api.entities.Notification.filter({ recipient_email: email, read: false }, "-created_date", 50);
  if (looks === before) setNavBadge("unread", current(unread).length);
}

// The latest notifications, for the open bell. Seeing them is reading them: all are saved as
// read, and the ones returned still say which were new.
export async function openNotifications(email) {
  const [latest, unread] = await Promise.all([
    api.entities.Notification.filter({ recipient_email: email }, "-created_date", 50),
    api.entities.Notification.filter({ recipient_email: email, read: false }, "-created_date", 500),
  ]);
  looks++;
  saving++;
  setNavBadge("unread", 0);
  Promise.all(unread.map((n) => api.entities.Notification.update(n.id, { read: true })))
    .catch((e) => console.error("Failed to mark notifications as read", e))
    .finally(() => { saving--; });
  return current(latest);
}

// The Lending tab's number. It's red when someone waits for an answer or a loan is late.
export function lendingBadge(badges, label) {
  const requests = badges.requests || [];
  return {
    count: openCount(badges),
    urgent: overdueCount(badges) > 0 || requests.some((r) => r.status === "pending"),
    label: [
      requests.length > 0 ? t("{label} ({count} pending)", { label, count: requests.length }) : label,
      overdueText(badges),
    ].filter(Boolean).join(" · "),
  };
}

export async function loadNavBadges(user) {
  const email = user.email;
  const shelf = { $in: shelfEmails(user) };
  const load = async (key, count) => {
    try {
      setNavBadge(key, await count());
    } catch (e) {
      console.error(`Failed to load the ${key} count`, e);
    }
  };
  await Promise.all([
    loadRequests(user),
    api.entities.Book.filter({ owner_email: shelf, status: "checked_out" }).then((books) => countLate(books.filter((b) => mayShow(user, b))))
      .catch((e) => console.error("Failed to load the late loans", e)),
    load("lateBorrowed", async () => late(await getBorrowed())),
    loadUnread(email).catch((e) => console.error("Failed to load the unread count", e)),
    // Service-role fetch so case-mismatched connection emails aren't hidden
    // by RLS — matches how the Friends page loads connections.
    load("friends", async () =>
      ((await getConnections()).connections || []).length),
  ]);
}
