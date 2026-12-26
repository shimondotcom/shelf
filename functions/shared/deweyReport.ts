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

export function summarize(events) {
  const people = (...kinds) => new Set(events.filter((e) => !kinds.length || kinds.includes(e.kind)).map((e) => e.user_email)).size;
  const of = (...kinds) => events.filter((e) => kinds.includes(e.kind));
  return {
    messages: events.length,
    people: people(),
    searches: of("find_free", "find_lent", "find_far", "find_none").length,
    found: of("find_free", "find_lent").length,
    requests: of("borrow_request").length,
    lenders: people("added_books"),
    failed: of("error").length,
    feedback: tally(of("complaint", "expected")),
    ideas: byPeople(of("suggestion")),
    unclear: tally(of("unclear")),
    missing: tally(of("find_none")),
  };
}
