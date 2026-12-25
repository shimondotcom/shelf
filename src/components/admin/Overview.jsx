import { BarChart, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, CircleCheck } from "lucide-react";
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

function Attention({ attention: a, openTab }) {
  const items = [
    a.requests > 0 && [tn(a.requests, "{count} borrow request has waited 3 days or more", "{count} borrow requests have waited 3 days or more"), "lending"],
    a.overdue > 0 && [tn(a.overdue, "{count} book is overdue", "{count} books are overdue"), "lending"],
    a.joins > 0 && [tn(a.joins, "{count} person is waiting to join a group", "{count} people are waiting to join a group"), "lending"],
    a.waitlist > 0 && [tn(a.waitlist, "{count} person is on the waitlist", "{count} people are on the waitlist"), "people"],
    a.feedback > 0 && [tn(a.feedback, "Someone told Dewey he got it wrong", "Dewey was told {count} times that he got it wrong"), "dewey"],
    a.errors > 0 && [tn(a.errors, "Dewey ran into {count} error", "Dewey ran into {count} errors"), "dewey"],
  ].filter(Boolean);
  if (!items.length) {
    return (
      <Panel className="flex items-center gap-2 px-4 py-3 text-sm">
        <CircleCheck className="w-4 h-4 text-primary shrink-0" /> {t("Nothing needs you right now.")}
      </Panel>
    );
  }
  return (
    <Panel className="divide-y divide-border">
      {items.map(([text, tab]) => (
        <button key={text} onClick={() => openTab(tab)} className="w-full min-h-11 flex items-center gap-3 px-4 py-2.5 text-sm text-start hover:bg-secondary/60 first:rounded-t-xl last:rounded-b-xl">
          <span className="w-2 h-2 rounded-full bg-clay shrink-0" aria-hidden="true" />
          <span className="flex-1">{text}</span>
          <ArrowRight className="w-4 h-4 text-muted-foreground rtl:rotate-180" />
        </button>
      ))}
    </Panel>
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

export default function Overview({ stats, openTab }) {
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
      <Section title={t("Needs a look")}><Attention attention={stats.attention} openTab={openTab} /></Section>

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
