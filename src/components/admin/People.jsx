import { useState } from "react";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INVITES } from "@/lib/inviteOnly";
import { t } from "@/i18n";
import Invites from "./Invites";
import { ago, day, Nothing, Table } from "./parts";

const COLUMNS = [
  { key: "name", label: t("Name") },
  { key: "active", label: t("Last active") },
  { key: "joined", label: t("Joined") },
  { key: "books", label: t("Books") },
  { key: "friends", label: t("Friends") },
  { key: "groups", label: t("Groups") },
  { key: "loans", label: t("Loans") },
];

const Tag = ({ children }) => <span className="px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground text-[11px] font-medium">{children}</span>;

const cells = {
  name: (p) => (
    <div className="min-w-[180px]">
      <div className="flex flex-wrap items-center gap-1.5 font-medium">
        <bdi>{p.name}</bdi>
        {p.whatsapp && <Tag>WhatsApp</Tag>}
        {p.plus && <Tag>Plus</Tag>}
      </div>
      {p.email && p.email !== p.name && <div className="text-xs text-muted-foreground"><bdi>{p.email}</bdi></div>}
    </div>
  ),
  active: (p) => <span className="whitespace-nowrap">{ago(p.active)}</span>,
  joined: (p) => <span className="whitespace-nowrap">{day(p.joined)}</span>,
};

function InvitesLeft({ person: p, reload }) {
  const [busy, setBusy] = useState(false);
  const refill = async () => {
    setBusy(true);
    await api.functions.invoke("manageInvites", { action: "refill", user_id: p.id }).then(reload)
      .catch((e) => console.error("Could not refill invites", e));
    setBusy(false);
  };
  if (p.invites === null) return "∞";
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {p.invites}
      {p.invites < INVITES && <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-muted-foreground" disabled={busy} onClick={refill}>{t("Refill")}</Button>}
    </span>
  );
}

export default function People({ people, waitlist, reload }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "active", down: true });

  const words = search.trim().toLowerCase();
  const value = (p) => {
    const v = p[sort.key];
    if (typeof v === "number") return v;
    return sort.key === "name" ? v.toLowerCase() : v ? new Date(v).getTime() : 0;
  };
  const shown = people
    .filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(words))
    .sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      const order = typeof x === "string" ? x.localeCompare(y) : x - y;
      return sort.down ? -order : order;
    });

  // waitlist is null while Shelf is open to everyone. Admins have no limit on invites.
  const columns = [...COLUMNS, ...(waitlist ? [{ key: "invites", label: t("Invites left") }] : [])].map(({ key, label }) => {
    const on = sort.key === key;
    const Arrow = sort.down ? ArrowDown : ArrowUp;
    return {
      key,
      sorted: on ? (sort.down ? "descending" : "ascending") : undefined,
      header: (
        <button className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => setSort({ key, down: on ? !sort.down : key !== "name" })}>
          {label}{on && <Arrow className="w-3 h-3" />}
        </button>
      ),
      cell: key === "invites" ? (p) => <InvitesLeft person={p} reload={reload} /> : cells[key] || ((p) => <span className={p[key] ? "" : "text-muted-foreground"}>{p[key]}</span>),
    };
  });

  return (
    <div className="space-y-4">
      {waitlist && <Invites waitlist={waitlist} reload={reload} />}
      <div className="relative max-w-sm">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search by name or email")} aria-label={t("Search by name or email")} className="ps-9" />
      </div>
      {shown.length ? <Table columns={columns} rows={shown} /> : <Nothing>{t("Nobody found.")}</Nothing>}
    </div>
  );
}
