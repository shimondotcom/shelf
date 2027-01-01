// What a stretch of Dewey's chats adds up to, for Monday's email to the admins
// (sendDeweyReport) and the admin page (adminStats.ts). Nobody is named.
const MOST = 25;

// Ideas, with how many different people had each one.
const byPeople = (rows) => tally([...new Map(rows.map((e) => [`${e.user_email} ${(e.wanted || e.said || "").toLowerCase()}`, e])).values()]);

// The same words from several people count once, with how often: [["piranesi", 3], …].
export function tally(rows) {
  const seen = new Map();
  for (const { said: words, wanted } of rows) {
    const said = wanted || words;
    if (!said) continue;
    const key = said.toLowerCase().replace(/[?.!\s]+$/, "");
    const entry = seen.get(key) || [said, 0];
    entry[1]++;
    seen.set(key, entry);
  }
  return [...seen.values()].sort((a, b) => b[1] - a[1]).slice(0, MOST);
}

// Ideas marked by the read-through of Dewey's chats (extra.reviewed = { at, note }), each once,
// newest first. One that someone has asked for again since is still open.
function settled(rows) {
  const words = (e) => (e.wanted || e.said || "").toLowerCase();
  const open = new Set(rows.filter((e) => !e.reviewed).map(words));
  const done = rows.filter((e) => e.reviewed && words(e) && !open.has(words(e))).sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  return [...new Map(done.map((e) => [words(e), e]).reverse()).values()].reverse().slice(0, MOST)
    .map((e) => ({ said: e.wanted || e.said, note: e.reviewed.note || "" }));
}

// Photos of whole shelves (server/agent/shelfPhoto.js): how many books he read, and what people made of
// his lists. "left" can also be a book he read well that they'd rather not lend.
function shelves(events) {
  const sum = (kind, field) => events.reduce((n, e) => n + (e.kind === kind ? e.shelf?.[field] || 0 : 0), 0);
  return {
    photos: events.filter((e) => e.kind === "shelf_photo").length,
    read: sum("shelf_photo", "read") + sum("shelf_photo", "owned"),
    unread: sum("shelf_photo", "unread"),
    added: sum("shelf_answer", "added"),
    fixed: sum("shelf_answer", "fixed"),
    left: sum("shelf_answer", "left_out"),
    videos: events.filter((e) => e.kind === "video").length,
  };
}

export function summarize(events) {
  const people = (...kinds) => new Set(events.filter((e) => !kinds.length || kinds.includes(e.kind)).map((e) => e.user_email)).size;
  const of = (...kinds) => events.filter((e) => kinds.includes(e.kind));
  return {
    messages: events.length,
    people: people(),
    searches: of("find_free", "find_lent", "find_none").length,
    found: of("find_free", "find_lent").length,
    requests: of("borrow_request").length,
    suggested: events.filter((e) => e.suggest === "offered").length, // a book to borrow, after they added theirs (server/agent/suggest.js)
    taken: events.filter((e) => e.suggest === "taken").length,
    lenders: people("added_books"),
    failed: of("error").length,
    feedback: tally(of("complaint", "expected")),
    ideas: byPeople(of("suggestion").filter((e) => !e.reviewed)),
    settled: settled(of("suggestion")),
    unclear: tally(of("unclear")),
    shelves: shelves(events),
    missing: tally(of("find_none")),
  };
}
