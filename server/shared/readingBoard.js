import { activeMembership, normEmail, publicEmail, publicName } from "./groups.js";
import { WEEK, dayOf, daysBefore, readSince } from "./reading.js";
const BOARD_ACTIONS = ["join", "leave", "show_book", "hide_book", "clap", "unclap"];
const onBoard = (m) => !!m.board;
const freshClaps = (m, today) => (Array.isArray(m.claps) ? m.claps : []).filter((c) => c.day > daysBefore(today, WEEK));
async function board(entities, mine, now) {
  const members = (await entities.GroupMembership.filter({ group_id: mine.group_id, status: "active" })).filter(onBoard);
  if (!onBoard(mine)) return { joined: false, count: members.length, people: [] };
  const emails = [...new Set(members.map((m) => normEmail(m.user_email)))];
  const since = new Date(now.getTime() - (WEEK + 1) * 864e5).toISOString();
  const [users, rows] = await Promise.all([
    entities.User.filter({ email: { $in: emails } }),
    entities.Reading.filter({ user_email: { $in: emails }, read_at: { $gte: since } }, "-read_at", 5e3)
  ]);
  const showing = new Set(members.filter((m) => m.board.book).map((m) => normEmail(m.user_email)));
  const current = rows.filter((r) => r.status === "reading" && showing.has(normEmail(r.user_email)));
  const ids = [...new Set(current.map((r) => r.book_id).filter(Boolean))];
  const books = new Map((ids.length ? await entities.Book.filter({ id: { $in: ids } }, null, ids.length) : []).map((b) => [b.id, b]));
  const open = (r) => {
    const book = books.get(r.book_id);
    return !book || !book.only_me && (!r.held || book.status === "personal");
  };
  const people = members.map((m) => {
    const email = normEmail(m.user_email);
    const user = users.find((u) => normEmail(u.email) === email);
    const today = dayOf(user || {}, now);
    const theirs = rows.filter((r) => normEmail(r.user_email) === email);
    const claps = freshClaps(m, today).filter((c) => members.some((x) => x.id === c.from));
    const read = readSince(theirs, daysBefore(today, WEEK - 1));
    return {
      id: m.id,
      name: publicName(user?.full_name || m.user_name, ""),
      email: publicEmail(m.user_email, mine.user_email),
      isMe: m.id === mine.id,
      pages: read.pages,
      days: read.days,
      books: [...new Set(current.filter((r) => normEmail(r.user_email) === email && open(r)).map((r) => r.title).filter(Boolean))],
      claps: claps.length,
      clapped: claps.some((c) => c.from === mine.id)
    };
  }).sort((a, b) => b.pages - a.pages || b.days - a.days || a.name.localeCompare(b.name));
  return { joined: true, showBook: !!mine.board.book, count: people.length, people };
}
async function readingBoard(api, user, { group_id, action, member_id }, now = /* @__PURE__ */ new Date()) {
  const { entities } = api.asServiceRole;
  let mine = await activeMembership(api, group_id, user.email);
  if (!mine) return { status: 403, error: "You are not a member of this group." };
  const refused = { status: 400, error: "Something went wrong. Please try again." };
  if (action && !BOARD_ACTIONS.includes(action)) return refused;
  if (action === "join") {
    if (!onBoard(mine)) mine = await entities.GroupMembership.update(mine.id, { board: { book: false } });
  } else if (action === "leave") {
    mine = await entities.GroupMembership.update(mine.id, { board: null, claps: null });
  } else if (action) {
    if (!onBoard(mine)) return refused;
    if (action === "show_book" || action === "hide_book") {
      mine = await entities.GroupMembership.update(mine.id, { board: { book: action === "show_book" } });
    } else {
      const them = member_id && member_id !== mine.id ? (await entities.GroupMembership.filter({ id: member_id, group_id, status: "active" }))[0] : null;
      if (!them || !onBoard(them)) return refused;
      const today = dayOf(user, now);
      const others = freshClaps(them, today).filter((c) => c.from !== mine.id);
      await entities.GroupMembership.update(them.id, { claps: action === "clap" ? [...others, { from: mine.id, day: today }] : others });
    }
  }
  return board(entities, mine, now);
}
export {
  BOARD_ACTIONS,
  readingBoard
};
