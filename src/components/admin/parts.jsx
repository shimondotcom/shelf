import { cn } from "@/lib/utils";
import { locale, t, tn } from "@/i18n";

const DAY = 24 * 60 * 60 * 1000;

export const day = (date, options = { month: "short", day: "numeric" }) => {
  if (!date) return "—";
  // A plain date ("2026-12-25") is that day everywhere, so don't shift it by the time zone.
  const plain = /^\d{4}-\d\d-\d\d$/.test(date);
  const old = new Date(date).getFullYear() !== new Date().getFullYear();
  return new Date(date).toLocaleDateString(locale, { ...options, ...(old && { year: "numeric" }), ...(plain && { timeZone: "UTC" }) });
};

export function ago(date) {
  if (!date) return "—";
  const midnight = (d) => new Date(d).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(Date.now()) - midnight(date)) / DAY);
  if (days <= 0) return t("Today");
  if (days === 1) return t("Yesterday");
  return days < 30 ? tn(days, "{count} day ago", "{count} days ago") : day(date);
}

export function Section({ title, note, children, className }) {
  return (
    <section className={className}>
      <h2 className="font-fraunces text-lg font-medium">{title}</h2>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export const Panel = ({ className, children }) => (
  <div className={cn("bg-card border border-border rounded-xl", className)}>{children}</div>
);

export const Nothing = ({ children }) => (
  <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">{children}</p>
);

export function Tile({ label, value, note }) {
  return (
    <Panel className="p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="font-fraunces text-3xl font-medium mt-1">{value.toLocaleString(locale)}</div>
      {note && <div className="text-xs text-muted-foreground mt-1">{note}</div>}
    </Panel>
  );
}

// columns: [{ label, cell: (row) => …, className? }]. On phones the table scrolls sideways.
export function Table({ columns, rows }) {
  return (
    <Panel className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            {columns.map(({ key, label, header, sorted, className }) => (
              <th key={key} aria-sort={sorted} className={cn("text-start px-4 py-2.5 font-medium text-muted-foreground whitespace-nowrap", className)}>{header || label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id || i} className="border-b border-border last:border-0">
              {columns.map(({ key, cell, className }) => (
                <td key={key} className={cn("px-4 py-3 align-top", className)}>{cell(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
