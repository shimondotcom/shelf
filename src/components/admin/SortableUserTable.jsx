import { useState } from "react";
import { ArrowUp, ArrowDown } from "lucide-react";
import { t } from "@/i18n";

// All users, sortable by Friends or Books (click a heading to toggle asc/desc).
export default function SortableUserTable({ users }) {
  const [sortKey, setSortKey] = useState("friendCount");
  const [dir, setDir] = useState("desc");

  const toggle = (key) => {
    if (key === sortKey) setDir(dir === "desc" ? "asc" : "desc");
    else { setSortKey(key); setDir("desc"); }
  };

  const sorted = [...users].sort((a, b) => {
    const diff = (a[sortKey] || 0) - (b[sortKey] || 0);
    return dir === "asc" ? diff : -diff;
  });

  if (users.length === 0) {
    return <p className="text-muted-foreground text-sm py-8 text-center">{t("No users yet.")}</p>;
  }

  const SortHeader = ({ label, sortField }) => (
    <th className="text-start px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
      <button onClick={() => toggle(sortField)} className="inline-flex items-center gap-1 hover:text-foreground transition-colors uppercase">
        {label}
        {sortKey === sortField && (dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
      </button>
    </th>
  );

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden overflow-x-auto">
      <table className="w-full text-sm min-w-[600px]">
        <thead>
          <tr className="border-b border-border bg-muted/40">
            <th className="text-start px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("Name")}</th>
            <th className="text-start px-4 py-2.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("Email")}</th>
            <SortHeader label={t("Friends")} sortField="friendCount" />
            <SortHeader label={t("Books")} sortField="bookCount" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((u) => (
            <tr key={u.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
              <td className="px-4 py-3">{u.full_name || "—"}</td>
              <td className="px-4 py-3">{u.email}</td>
              <td className="px-4 py-3 font-medium text-blue-600">{u.friendCount}</td>
              <td className="px-4 py-3">{u.bookCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}