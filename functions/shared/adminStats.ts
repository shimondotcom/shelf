// Everything the admin page shows, counted from the tables (getAdminStats).
//
// It stays within the Privacy page: reading is only counted, never which book or page, and
// what people wrote to Dewey comes without their name, as in Monday's email. Books someone
// hid (only_me) are counted but never listed.
import { progress } from "./groupGoal.ts";
import { normEmail, personName, publicEmail } from "./groups.ts";
import { dayIn } from "./nudges.ts";
import { isPlus } from "./plans.ts";
import { daysBefore } from "./reading.ts";
import { summarize } from "./deweyReport.ts";
import { inviteOnly, leftOf, waiting as onWaitlist } from "./inviteOnly.ts";

export const PERIODS = [7, 28, 84];
const DAY = 24 * 60 * 60 * 1000;
const WAITING_DAYS = 3;
const LATEST = 20;

const time = (d) => (d ? new Date(d).getTime() : 0);
const newestFirst = (a, b) => time(b.at) - time(a.at);
const count = (rows, key) => rows.reduce((n, r) => (key(r) ? n.set(key(r), (n.get(key(r)) || 0) + 1) : n), new Map());

// What an admin cleared from "Needs a look", kept on their profile (users.extra.admin_cleared).
// Each thing on the list has its own key, so clearing hides those things and not the next one.
const KEPT = 2000;
export const clearedAfter = (before, keys, undo) => {
  const others = (before || []).filter((k) => !keys.includes(k));
  return undo ? others : [...others, ...keys].slice(-KEPT);
};

export function adminStats(tables, { days = 7, zone = "UTC", now = new Date(), cleared = [] } = {}) {
  // People on the waitlist are listed apart, and counted nowhere else.
  const everyone = tables.users;
  const users = everyone.filter((u) => !onWaitlist(u));
  const { books, libraries, history, connections, requests, groups, memberships, joinRequests, events, reading, links, subscriptions, videos = [], stickers: allStickers = [], stickerEvents = [], bookcases = [] } = tables;
  const stickers = allStickers.filter((s) => s.kind !== "home"); // the ones in street books
  const today = dayIn(zone, now);

  const userOf = new Map(everyone.map((u) => [normEmail(u.email), u]));
  const nameOf = (email, name = "") => personName(userOf.get(normEmail(email))?.full_name || name, email);
  const ownerOfLibrary = new Map(libraries.map((l) => [l.id, normEmail(l.owner_email)]));
  const bookOf = new Map(books.map((b) => [b.id, b]));
  const ownerOfBook = (b) => normEmail(b?.owner_email) || ownerOfLibrary.get(b?.library_id) || "";

  // Loans on record, and books that are out without one. Checking out your own book isn't a loan.
  const onRecord = new Set(history.filter((h) => h.status === "out").map((h) => h.book_id));
  const loans = [
    ...history.map((h) => ({
      id: h.id,
      at: h.created_date, title: h.book_title || bookOf.get(h.book_id)?.title || "", out: h.status === "out",
      lender: ownerOfLibrary.get(h.library_id) || ownerOfBook(bookOf.get(h.book_id)),
      borrower: normEmail(h.borrower_email), borrower_name: h.borrower_name,
      due: h.due_date || null, returned: h.returned_date || null, late: h.status === "returned_late",
    })),
    ...books.filter((b) => b.status === "checked_out" && !onRecord.has(b.id)).map((b) => ({
      id: b.id,
      at: b.checked_out_date || b.status_updated_at || b.created_date, title: b.title || "", out: true,
      lender: ownerOfBook(b), borrower: normEmail(b.borrower_email), borrower_name: b.borrower_name,
      due: b.due_date || null, returned: null, late: false,
    })),
  ].filter((l) => !l.borrower || l.borrower !== l.lender);

  // The last `days` calendar days, today included, and as many before them.
  const from = daysBefore(today, days - 1);
  const before = daysBefore(from, days);
  const dayOfRow = (d) => (time(d) > now.getTime() - (2 * days + 2) * DAY ? dayIn(zone, new Date(d)) : "");
  const inPeriod = (d) => dayOfRow(d) >= from;
  const versus = (rows, at = (r) => r.created_date) => {
    const on = rows.map((r) => dayOfRow(at(r)));
    return { now: on.filter((d) => d >= from).length, before: on.filter((d) => d >= before && d < from).length };
  };

  // Who did something, and when.
  const did = [
    ...books.map((b) => [ownerOfBook(b), b.created_date]),
    ...requests.map((r) => [normEmail(r.requester_email), r.created_date]),
    ...loans.flatMap((l) => [[l.lender, l.at], [l.borrower, l.at]]),
    ...connections.map((c) => [normEmail(c.requester_email), c.created_date]),
    ...events.map((e) => [normEmail(e.user_email), e.created_date]),
    ...reading.map((r) => [normEmail(r.user_email), r.read_at || r.created_date]),
    ...groups.map((g) => [normEmail(g.owner_email), g.created_date]),
    ...memberships.map((m) => [normEmail(m.user_email), m.joined_at || m.created_date]),
  ].filter(([email]) => userOf.has(email) && !onWaitlist(userOf.get(email)));
  const lastDid = new Map();
  const activeNow = new Set();
  const activeBefore = new Set();
  for (const [email, at] of did) {
    if (time(at) > time(lastDid.get(email))) lastDid.set(email, at);
    const day = dayOfRow(at);
    if (day >= from) activeNow.add(email);
    else if (day >= before) activeBefore.add(email);
  }

  const friendships = connections.filter((c) => c.status === "accepted");
  const members = memberships.filter((m) => m.status === "active");
  const joins = joinRequests.filter((r) => r.status === "pending" && groups.some((g) => g.id === r.group_id));
  const bookCount = count(books, ownerOfBook);
  const friendCount = count(friendships.flatMap((c) => [normEmail(c.requester_email), normEmail(c.recipient_email)]), (e) => e);
  const loanCount = count(loans.flatMap((l) => [l.lender, l.borrower]), (e) => e);
  const groupCount = count(members, (m) => normEmail(m.user_email));
  const onWhatsApp = new Set(links.map((l) => l.user_id));
  const plus = new Map(subscriptions.filter(isPlus).map((s) => [normEmail(s.user_email), !!s.stripe_subscription_id]));

  const invitesUsed = count(everyone, (u) => u.let_in_by);
  const inviterOf = (code) => {
    const u = code && everyone.find((x) => x.dewey_code === code);
    return u ? personName(u.full_name, u.email) : groups.find((g) => code && g.dewey_code === code)?.name || "";
  };
  const people = users.map((u) => {
    const email = normEmail(u.email);
    return {
      id: u.id, name: personName(u.full_name, u.email), email: publicEmail(u.email), joined: u.created_date,
      active: lastDid.get(email) || null,
      books: bookCount.get(email) || 0, friends: friendCount.get(email) || 0,
      groups: groupCount.get(email) || 0, loans: loanCount.get(email) || 0,
      whatsapp: onWhatsApp.has(u.id), plus: plus.has(email),
      invites: leftOf(u, invitesUsed.get(u.id) || 0),
    };
  });

  const loanView = (l) => ({
    id: l.id,
    at: l.at, title: l.title, lender: nameOf(l.lender), borrower: nameOf(l.borrower, l.borrower_name),
    due: l.due, returned: l.returned, late: l.late,
    overdue: l.out && l.due && l.due < today ? Math.round((Date.parse(today) - Date.parse(l.due)) / DAY) : 0,
  });
  const out = loans.filter((l) => l.out).map(loanView).sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
  const waiting = requests.filter((r) => r.status === "pending").map((r) => ({
    id: r.id, at: r.created_date, title: r.book_title || bookOf.get(r.book_id)?.title || "",
    borrower: nameOf(r.requester_email, r.requester_name), lender: nameOf(r.owner_email || ownerOfBook(bookOf.get(r.book_id)), r.owner_name),
    days: Math.floor((now.getTime() - time(r.created_date)) / DAY),
  })).sort((a, b) => time(a.at) - time(b.at));

  const hidden = new Set(cleared);
  const keys = (kind, rows, id = (r) => r.id) => rows.map((r) => `${kind}:${id(r)}`).filter((k) => !hidden.has(k));
  // The daily read-through of Dewey's chats marks the mistakes it dealt with: extra.reviewed = { at, note }.
  const open = (kind) => events.filter((e) => e.kind === kind && !e.reviewed);

  const dewey = summarize(events.filter((e) => inPeriod(e.created_date)));

  // Books added by one person on one day are one line.
  const added = new Map();
  for (const b of books) {
    const key = `${ownerOfBook(b)} ${String(b.created_date).slice(0, 10)}`;
    const line = added.get(key) || { kind: "books", who: ownerOfBook(b), at: b.created_date, n: 0 };
    line.n++;
    if (time(b.created_date) > time(line.at)) line.at = b.created_date;
    added.set(key, line);
  }
  const latest = [
    ...users.map((u) => ({ kind: "joined", at: u.created_date, name: personName(u.full_name, u.email) })),
    ...[...added.values()].sort(newestFirst).slice(0, LATEST).map(({ who, ...line }) => ({ ...line, name: nameOf(who) })),
    ...requests.map((r) => ({ kind: "asked", at: r.created_date, name: nameOf(r.requester_email, r.requester_name), title: r.book_title || "" })),
    ...loans.map((l) => ({ kind: "borrowed", at: l.at, name: nameOf(l.borrower, l.borrower_name), other: nameOf(l.lender), title: l.title })),
    ...loans.filter((l) => l.returned).map((l) => ({ kind: "returned", at: l.returned, name: nameOf(l.borrower, l.borrower_name), title: l.title })),
    ...friendships.map((c) => ({ kind: "friends", at: c.created_date, name: nameOf(c.requester_email, c.requester_name), other: nameOf(c.recipient_email, c.recipient_name) })),
    ...groups.map((g) => ({ kind: "group", at: g.created_date, name: nameOf(g.owner_email, g.owner_name), title: g.name || "" })),
  ].sort(newestFirst).slice(0, LATEST);

  // How many people and books there were at the end of each week, from the first one until now.
  // Those deleted since aren't in it.
  const [peopleAt, booksAt] = [users, books].map((rows) => rows.map((r) => time(r.created_date)).filter(Boolean).sort((a, b) => a - b));
  const starts = [peopleAt[0], booksAt[0]].filter(Boolean);
  const weeks = starts.length ? Math.floor((now.getTime() - Math.min(...starts)) / (7 * DAY)) + 1 : 0;
  const growth = starts.length ? Array.from({ length: weeks + 1 }, (_, i) => {
    const end = now.getTime() - (weeks - i) * 7 * DAY;
    const until = (times) => times.filter((x) => x <= end).length;
    return { day: dayIn(zone, new Date(end)), people: until(peopleAt), books: until(booksAt) };
  }) : [];

  // One bar a day, or a week in the longest period.
  const step = days > 28 ? 7 : 1;
  const perDay = (rows) => count(rows, (r) => dayOfRow(r.created_date));
  const [usersOn, booksOn, messagesOn] = [users, books, events].map(perDay);
  const chart = Array.from({ length: days / step }, (_, i) => {
    const start = daysBefore(today, days - 1 - i * step);
    const total = (on) => Array.from({ length: step }, (_, d) => on.get(daysBefore(start, -d)) || 0).reduce((a, b) => a + b, 0);
    return { day: start, people: total(usersOn), books: total(booksOn), messages: total(messagesOn) };
  });

  return {
    days, step,
    period: {
      active: { now: activeNow.size, before: activeBefore.size },
      people: versus(users), books: versus(books), requests: versus(requests), loans: versus(loans, (l) => l.at),
    },
    chart,
    growth,
    // What needs a look, whatever the period: the key of each thing, to clear it by.
    attention: {
      requests: keys("request", waiting.filter((r) => r.days >= WAITING_DAYS)),
      // With its due date, so a loan that got more time and is late again comes back.
      overdue: keys("overdue", out.filter((l) => l.overdue), (l) => `${l.id}:${l.due}`),
      joins: keys("join", joins),
      waitlist: keys("waitlist", everyone.filter(onWaitlist)),
      feedback: keys("feedback", open("complaint")),
      errors: keys("error", open("error")),
      bookcases: keys("bookcase", bookcases),
    },
    totals: {
      people: users.length, books: books.length, out: out.length, groups: groups.length, whatsapp: people.filter((p) => p.whatsapp).length,
      reading: new Set(reading.filter((r) => r.status === "reading").map((r) => normEmail(r.user_email))).size,
      paying: [...plus.values()].filter(Boolean).length, gifted: [...plus.values()].filter((paid) => !paid).length,
    },
    steps: {
      books: people.filter((p) => p.books).length,
      connected: people.filter((p) => p.friends || p.groups).length,
      loans: people.filter((p) => p.loans).length,
    },
    latest,
    people,
    // null while Shelf is open to everyone. Longest waiting first.
    waitlist: !inviteOnly() ? null : everyone.filter(onWaitlist).sort((a, b) => time(a.created_date) - time(b.created_date)).map((u) => ({
      id: u.id, name: personName(u.full_name, u.email), email: publicEmail(u.email), joined: u.created_date,
      whatsapp: onWhatsApp.has(u.id), invited_by: inviterOf(u.invited_code),
    })),
    lending: {
      waiting, out,
      // Asked for books of their own before a second one (shareFirst.ts), since the start.
      share: {
        asked: users.filter((u) => u.asked_to_share).length,
        added: users.filter((u) => u.asked_to_share && books.some((b) => ownerOfBook(b) === normEmail(u.email))).length,
        none: users.filter((u) => u.no_books_to_lend).length,
      },
      returned: loans.filter((l) => !l.out).map(loanView).sort((a, b) => time(b.returned || b.at) - time(a.returned || a.at)).slice(0, 50),
      groups: groups.map((g) => ({
        id: g.id, name: g.name || "", owner: nameOf(g.owner_email, g.owner_name), created: g.created_date,
        members: members.filter((m) => m.group_id === g.id).length,
        goal: progress(g, members.filter((m) => m.group_id === g.id).length),
        waiting: joins.filter((r) => r.group_id === g.id).length,
        link: !!g.join_link_active, // only whether it's on: the page asks getInviteLink for the link itself
      })).sort((a, b) => b.members - a.members),
    },
    dewey,
    // How many times the video Dewey links to was opened.
    video: videos.filter((v) => inPeriod(v.created_date)).reduce((n, v) => n + (v.count || 0), 0),
    // QR stickers in books at street bookcases, since the start. Nobody knows who scanned them.
    stickers: {
      printed: stickers.length, scanned: stickers.filter((s) => s.scans).length, named: stickers.filter((s) => s.title).length,
      taken: stickerEvents.filter((e) => e.kind === "taken").length, left: stickerEvents.filter((e) => e.kind === "left").length,
    },
    // What people told Dewey to do better, newest first, and what came of it.
    mistakes: events.filter((e) => ["complaint", "expected"].includes(e.kind) && e.said && inPeriod(e.created_date))
      .sort((a, b) => time(b.created_date) - time(a.created_date)).slice(0, 25)
      .map((e) => ({ id: e.id, said: e.said, reviewed: !!e.reviewed, note: e.reviewed?.note || "" })),
  };
}
