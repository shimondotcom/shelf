import { cn } from "@/lib/utils";

// A card of settings, one row each.
export function SettingsCard({ children }) {
  return <div className="bg-card border border-border rounded-2xl divide-y divide-border">{children}</div>;
}

// One setting: what it is, with its control at the end of the row. On phones the note goes
// below both. A `wide` control gets its own line there, so it doesn't squeeze the title.
export function SettingRow({ title, note, error, wide, children }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3.5">
      <h2 className={cn("font-inter tracking-normal text-sm font-medium", wide && "max-sm:col-span-2")}>{title}</h2>
      <div className={cn("sm:row-span-2", wide && "max-sm:order-last max-sm:col-span-2 max-sm:mt-2.5")}>{children}</div>
      <div className="max-sm:col-span-2 max-sm:mt-1 self-start">
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
        {error && <p role="alert" className="text-xs text-destructive mt-1">{error}</p>}
      </div>
    </div>
  );
}
