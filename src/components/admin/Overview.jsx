import { useState } from "react";
import { AreaChart, Area, BarChart, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import { ArrowRight, CircleCheck, ScanLine } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { isRtl, locale, rich, t, tn } from "@/i18n";
import { ago, day, Nothing, Tile, Panel, Section } from "./parts";

const strong = [<bdi className="font-medium" />, <bdi className="font-medium" />, <bdi className="font-medium" />];

function sentence({ kind, name, other, title, n }) {
  const who = { name, other, title };
  switch (kind) {
    case "joined": return rich("<0>{name}</0> joined", who, strong);
    case "books": return n === 1
      ? rich("<0>{name}</0> added a book", who, strong)
      : rich("<0>{name}</0> added {n} books", { ...who, n }, strong);
    case "asked": return rich("<0>{name}</0> asked to borrow <1>{title}</1>", who, strong);
    case "borrowed": return rich("<0>{name}</0> borrowed <1>{title}</1> from <2>{other}</2>", who, strong);
    case "returned": return rich("<0>{name}</0> returned <1>{title}</1>", who, strong);
    case "friends": return rich("<0>{name}</0> and <1>{other}</1> became friends", who, strong);
    default: return rich("<0>{name}</0> started the group <1>{title}</1>", who, strong);
  }
}

function Attention({ attention: a, openTab, reload }) {
  const [hidden, setHidden] = useState([]);
  const [last, setLast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const change = async (keys, undo) => {
    const before = hidden;
    setBusy(true);
    setError("");
    if (!undo) setHidden([...before, ...keys]);
    try {
      await api.functions.invoke("clearAttention", { keys, undo });
      await reload();
      if (undo) setHidden(before.filter((k) => !keys.includes(k)));
      setLast(undo ? null : keys);
    } catch (e) {
      setHidden(before);
      setError(e.message);
    }
    setBusy(false);
  };

  const waiting = (keys) => keys.filter((k) => !hidden.includes(k));
  const items = [
    ["bookcases", "bookcases", (n) => tn(n, "{count} street bookcase needs a decision", "{count} street bookcases need a decision")],
    ["requests", "lending", (n) => tn(n, "{count} borrow request has waited 3 days or more", "{count} borrow requests have waited 3 days or more")],
    ["overdue", "lending", (n) => tn(n, "{count} book is overdue", "{count} books are overdue")],
    ["joins", "lending", (n) => tn(n, "{count} person is waiting to join a group", "{count} people are waiting to join a group")],
    ["waitlist", "people", (n) => tn(n, "{count} person is on the waitlist", "{count} people are on the waitlist")],
    ["feedback", "dewey", (n) => tn(n, "Someone told Dewey he got it wrong", "Dewey was told {count} times that he got it wrong")],
    ["errors", "dewey", (n) => tn(n, "Dewey ran into {count} error", "Dewey ran into {count} errors")],
  ].map(([kind, tab, text]) => ({ kind, tab, text, keys: waiting(a[kind] || []) })).filter((i) => i.keys.length);

  return (
    <>
      {items.length === 0 ? (
        <Panel className="flex items-center gap-2 px-4 py-3 text-sm">
          <CircleCheck className="w-4 h-4 text-primary shrink-0" /> {t("Nothing needs you right now.")}
        </Panel>
      ) : (
        <Panel className="divide-y divide-border overflow-hidden">
          {items.map(({ kind, tab, text, keys }) => (
            <div key={kind} className="flex items-stretch">
              <button onClick={() => openTab(tab)} className="flex-1 min-w-0 min-h-11 flex items-center gap-3 ps-4 pe-2 py-2.5 text-sm text-start hover:bg-secondary/60">
                <span className="w-2 h-2 rounded-full bg-clay shrink-0" aria-hidden="true" />
                <span className="flex-1">
                  {text(keys.length)}
                  {tab === "dewey" && <span className="block text-xs text-muted-foreground">{t("Leaves this list by itself once it's been looked into.")}</span>}
                </span>
                <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 rtl:rotate-180" />
              </button>
              <button
                onClick={() => change(keys, false)}
                disabled={busy}
                aria-label={t("Clear: {what}", { what: text(keys.length) })}
                className="shrink-0 px-4 text-sm font-medium text-primary border-s border-border hover:bg-secondary/60 disabled:opacity-50"
              >
                {t("Clear")}
              </button>
            </div>
          ))}
        </Panel>
      )}
      {error && <p role="alert" className="text-sm text-destructive mt-2">{error}</p>}
      {last && !error && (
        <p role="status" className="text-sm text-muted-foreground mt-2">
          {t("Cleared. It only comes back if something new happens.")}{" "}
          <button onClick={() => change(last, true)} disabled={busy} className="font-medium text-primary hover:underline disabled:opacity-50">{t("Undo")}</button>
        </p>
      )}
    </>
  );
}

function Bars({ title, data, field, step }) {
  const total = data.reduce((n, d) => n + d[field], 0);
  const Tip = ({ active, payload }) => active && payload?.length ? (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-sm">
      <div className="text-muted-foreground">{step > 1 ? t("Week from {date}", { date: day(payload[0].payload.day) }) : day(payload[0].payload.day)}</div>
      <div className="font-medium mt-0.5">{payload[0].value.toLocaleString(locale)}</div>
    </div>
  ) : null;
  return (
    <Panel className="p-4">
      <div className="text-sm font-medium">{title}</div>
      {total === 0 ? (
        <div className="h-32 flex items-center justify-center text-sm text-muted-foreground">{t("None yet")}</div>
      ) : (
        <div className="h-32 mt-3" dir="ltr" role="img" aria-label={`${title}: ${total}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <XAxis dataKey="day" reversed={isRtl} tickFormatter={(d) => day(d)} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis orientation={isRtl ? "right" : "left"} width={30} tickCount={3} allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} />
              <Tooltip content={<Tip />} cursor={{ fill: "hsl(var(--muted))" }} />
              <Bar dataKey={field} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

// The total over time. People and books each have their own chart, because there are so many
// more books that the line for people would look flat next to them.
function Growth({ title, data, field }) {
  const total = data.at(-1)[field];
  const Tip = ({ active, payload }) => active && payload?.length ? (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-sm">
      <div className="text-muted-foreground">{day(payload[0].payload.day)}</div>
      <div className="font-medium mt-0.5">{payload[0].value.toLocaleString(locale)}</div>
    </div>
  ) : null;
  return (
    <Panel className="p-4">
      <div className="flex justify-between gap-3 text-sm font-medium"><span>{title}</span><span>{total.toLocaleString(locale)}</span></div>
      <div className="h-44 mt-3" dir="ltr" role="img" aria-label={`${title}: ${total}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
            <XAxis dataKey="day" reversed={isRtl} tickFormatter={(d) => day(d)} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} interval="preserveStartEnd" minTickGap={40} />
            <YAxis orientation={isRtl ? "right" : "left"} width={34} tickCount={4} allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} />
            <Tooltip content={<Tip />} cursor={{ stroke: "hsl(var(--muted-foreground))" }} />
            <Area type="linear" dataKey={field} stroke="hsl(var(--primary))" strokeWidth={2} fill="hsl(var(--primary))" fillOpacity={0.1} activeDot={{ r: 4 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function Step({ label, value, of }) {
  const percent = of ? Math.round((value / of) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground whitespace-nowrap">{t("{value} ({percent}%)", { value, percent })}</span>
      </div>
      <div className="h-2 rounded-full bg-muted mt-1.5 overflow-hidden">
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export default function Overview({ stats, openTab, reload }) {
  const { period: p, totals, steps } = stats;
  const before = ({ before: n }) => t("{n} in the period before", { n });
  const now = [
    [t("People"), totals.people],
    [t("Books"), totals.books],
    [t("Books lent out"), totals.out],
    [t("Groups"), totals.groups],
    [t("Connected to WhatsApp"), totals.whatsapp],
    [t("Reading a book now"), totals.reading],
    [t("Paying for Shelf Plus"), totals.paying],
    ...(totals.gifted ? [[t("Shelf Plus as a gift"), totals.gifted]] : []),
  ];
  return (
    <div className="space-y-8">
      <Section title={t("Needs a look")}><Attention attention={stats.attention} openTab={openTab} reload={reload} /></Section>

      <Section title={t("What happened")}>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Tile label={t("Active people")} value={p.active.now} note={before(p.active)} />
          <Tile label={t("New people")} value={p.people.now} note={before(p.people)} />
          <Tile label={t("Books added")} value={p.books.now} note={before(p.books)} />
          <Tile label={t("Asked to borrow")} value={p.requests.now} note={before(p.requests)} />
          <Tile label={t("Books lent")} value={p.loans.now} note={before(p.loans)} />
        </div>
        <p className="text-xs text-muted-foreground mt-2">{t("Active means they added, asked for, lent, borrowed or read a book, made a friend, joined a group or texted Dewey. Only looking around isn't counted.")}</p>
        <div className="grid md:grid-cols-3 gap-3 mt-4">
          <Bars title={t("New people")} data={stats.chart} field="people" step={stats.step} />
          <Bars title={t("Books added")} data={stats.chart} field="books" step={stats.step} />
          <Bars title={t("Messages to Dewey")} data={stats.chart} field="messages" step={stats.step} />
        </div>
      </Section>

      {stats.growth.length > 0 && (
        <Section title={t("Growth")} note={t("Totals since the start, week by week")}>
          <div className="grid md:grid-cols-2 gap-3">
            <Growth title={t("People")} data={stats.growth} field="people" />
            <Growth title={t("Books")} data={stats.growth} field="books" />
          </div>
        </Section>
      )}

      <div className="grid lg:grid-cols-2 gap-8">
        <Section title={t("How far people get")} note={t("Everyone who ever joined")}>
          <Panel className="p-4 space-y-4">
            <Step label={t("Joined")} value={totals.people} of={totals.people} />
            <Step label={t("Have books on their shelf")} value={steps.books} of={totals.people} />
            <Step label={t("Have a friend or a group")} value={steps.connected} of={totals.people} />
            <Step label={t("Lent or borrowed a book")} value={steps.loans} of={totals.people} />
          </Panel>
        </Section>
        <Section title={t("Shelf today")} note={t("Totals, whatever period you pick")}>
          <Panel className="px-4 py-2">
            <dl className="divide-y divide-border text-sm">
              {now.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-2">
                  <dt>{label}</dt><dd className="font-medium">{value.toLocaleString(locale)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </Section>
      </div>

      {stats.stickers?.printed > 0 && (
        <Section title={t("Book stickers")} note={t("Since the start")}>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Tile label={t("Printed")} value={stats.stickers.printed} />
            <Tile label={t("Scanned at least once")} value={stats.stickers.scanned} />
            <Tile label={t("Tied to a book")} value={stats.stickers.named} />
            <Tile label={t("Taken home")} value={stats.stickers.taken} />
            <Tile label={t("Left at a bookcase")} value={stats.stickers.left} />
          </div>
          <Button variant="outline" className="mt-3 h-11 gap-2" asChild><Link to="/admin/stickers"><ScanLine className="w-4 h-4" /> {t("Activate stickers")}</Link></Button>
        </Section>
      )}

      <Section title={t("Latest")}>
        {stats.latest.length === 0 ? <Nothing>{t("Nothing yet.")}</Nothing> : (
          <Panel className="divide-y divide-border">
            {stats.latest.map((line, i) => (
              <div key={i} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                <span className="min-w-0 break-words">{sentence({ ...line, name: line.name || t("Someone"), other: line.other || t("Someone") })}</span>
                <span className="text-muted-foreground whitespace-nowrap">{ago(line.at)}</span>
              </div>
            ))}
          </Panel>
        )}
      </Section>
    </div>
  );
}
