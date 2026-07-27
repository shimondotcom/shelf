const DAY = 24 * 60 * 60 * 1000;

function within(dateStr, days) {
  if (!dateStr) return false;
  return Date.now() - new Date(dateStr).getTime() < days * DAY;
}

// "What happened this week" — new signups and who added which books.
export default function WeeklyActivity({ books, users, libraries, days = 7 }) {
  const newUsers = users.filter((u) => within(u.created_date, days));
  const newBooks = books.filter((b) => within(b.created_date, days));

  const ownerOf = (book) => {
    const lib = libraries.find((l) => l.id === book.library_id);
    return book.owner_email || lib?.owner_email || "Unknown";
  };

  const byUser = {};
  for (const b of newBooks) {
    const key = ownerOf(b);
    (byUser[key] ||= []).push(b);
  }
  const contributors = Object.entries(byUser).sort((a, b) => b[1].length - a[1].length);

  const nameFor = (email) => users.find((u) => u.email === email)?.full_name || email;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="font-medium mb-3">New Users ({newUsers.length})</h3>
        {newUsers.length === 0 ? (
          <p className="text-sm text-muted-foreground">No new signups this week.</p>
        ) : (
          <ul className="space-y-2">
            {newUsers.map((u) => (
              <li key={u.id} className="flex items-center justify-between text-sm">
                <span className="truncate">{u.full_name || u.email}</span>
                <span className="text-xs text-muted-foreground shrink-0 ml-2">
                  {new Date(u.created_date).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-card border border-border rounded-xl p-5">
        <h3 className="font-medium mb-3">Books Added ({newBooks.length})</h3>
        {contributors.length === 0 ? (
          <p className="text-sm text-muted-foreground">No books added this week.</p>
        ) : (
          <ul className="space-y-3">
            {contributors.map(([email, list]) => (
              <li key={email}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium truncate">{nameFor(email)}</span>
                  <span className="text-xs text-primary font-medium shrink-0 ml-2">{list.length} books</span>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {list.slice(0, 4).map((b) => b.title).join(", ")}
                  {list.length > 4 ? ` +${list.length - 4} more` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}