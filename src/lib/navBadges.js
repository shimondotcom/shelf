import { useSyncExternalStore } from "react";
import { api } from "@/api/client";
import { daysUntilDue } from "@/lib/loanDates";
import { getBorrowed, getConnections } from "@/lib/preload";
import { mayShow, shelfEmails } from "@/lib/sharedShelf";
import { t, tn } from "@/i18n";

// Tiny shared store for the counts shown in the navigation (side menu, phone tab
// bar and phone header). AppShell loads them; pages update them as things change.
//   lending: borrow requests waiting for an answer
//   lent:    your books that are out on loan
//   lateLent, lateBorrowed: loans past their due date, yours to others and theirs to you
//   unread:  unread notifications
//   friends: number of friends, null until known
let state = { lending: 0, lent: 0, lateLent: 0, lateBorrowed: 0, unread: 0, friends: null };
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
export function countLent(books) {
  const lent = books.filter((b) => b.status === "checked_out");
  setNavBadge("lateLent", late(lent));
  setNavBadge("lent", lent.length);
}

// The Lending tab's number is the books you've lent out. It's red when a borrow request waits
// or a loan is late, with a plain dot when there's no number to turn red.
export function lendingBadge({ lending, lent, lateLent, lateBorrowed }, label) {
  const overdue = lateLent + lateBorrowed;
  const urgent = lending > 0 || overdue > 0;
  return {
    count: lent,
    urgent,
    dot: urgent && lent === 0,
    label: [
      lending > 0 ? t("{label} ({count} pending)", { label, count: lending }) : label,
      lent > 0 && t("{count} lent out", { count: lent }),
      overdue > 0 && tn(overdue, "{count} book overdue", "{count} books overdue"),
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
    load("lending", async () =>
      (await api.entities.LendingRequest.filter({ owner_email: shelf, status: "pending" }, "-created_date", 100)).length),
    api.entities.Book.filter({ owner_email: shelf, status: "checked_out" }).then((books) => countLent(books.filter((b) => mayShow(user, b))))
      .catch((e) => console.error("Failed to load the lent count", e)),
    load("lateBorrowed", async () => late(await getBorrowed())),
    load("unread", async () =>
      (await api.entities.Notification.filter({ recipient_email: email, read: false }, "-created_date", 50)).length),
    // Service-role fetch so case-mismatched connection emails aren't hidden
    // by RLS — matches how the Friends page loads connections.
    load("friends", async () =>
      ((await getConnections()).connections || []).length),
  ]);
}
