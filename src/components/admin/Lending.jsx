import { t, tn } from "@/i18n";
import CopyInviteLink from "./CopyInviteLink";
import { ago, day, Nothing, Section, Table } from "./parts";

const Alert = ({ children }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium">
    <span className="w-2 h-2 rounded-full bg-clay" aria-hidden="true" />{children}
  </span>
);

const book = { key: "title", label: t("Book"), cell: (r) => <bdi className="font-medium">{r.title || "—"}</bdi>, className: "min-w-[160px]" };
const borrower = { key: "borrower", label: t("Borrower"), cell: (r) => <bdi>{r.borrower || "—"}</bdi> };
const lender = { key: "lender", label: t("Lender"), cell: (r) => <bdi>{r.lender || "—"}</bdi> };

export default function Lending({ lending }) {
  const { waiting, out, returned, groups, share } = lending;
  return (
    <div className="space-y-8">
      <Section title={t("Waiting for an answer ({count})", { count: waiting.length })}>
        {waiting.length ? (
          <Table rows={waiting} columns={[book, borrower, lender, { key: "at", label: t("Asked"), cell: (r) => (r.days >= 3 ? <Alert>{ago(r.at)}</Alert> : ago(r.at)) }]} />
        ) : <Nothing>{t("No requests are waiting.")}</Nothing>}
      </Section>
      <Section title={t("Lent out now ({count})", { count: out.length })}>
        {out.length ? (
          <Table rows={out} columns={[book, borrower, lender, {
            key: "due", label: t("Due"),
            cell: (r) => (r.overdue ? <Alert>{tn(r.overdue, "{count} day overdue", "{count} days overdue")}</Alert> : day(r.due)),
          }]} />
        ) : <Nothing>{t("No books are out.")}</Nothing>}
      </Section>
      <Section title={t("Returned")}>
        {returned.length ? (
          <Table rows={returned} columns={[book, borrower, lender, {
            key: "returned", label: t("Returned"),
            cell: (r) => <span className="whitespace-nowrap">{day(r.returned)}{r.late && <span className="text-muted-foreground"> · {t("late")}</span>}</span>,
          }]} />
        ) : <Nothing>{t("Nothing yet.")}</Nothing>}
      </Section>
      <Section title={t("Asked for books before borrowing again")}>
        <p className="text-sm">{t("Asked: {asked}. Have books now: {added}. Said they have none: {none}.", share)}</p>
      </Section>
      <Section title={t("Groups ({count})", { count: groups.length })}>
        {groups.length ? (
          <Table rows={groups} columns={[
            { key: "name", label: t("Name"), cell: (g) => <bdi className="font-medium">{g.name}</bdi> },
            { key: "link", label: t("Invite link"), cell: (g) => (g.link ? <CopyInviteLink groupId={g.id} /> : <span className="text-muted-foreground">{t("Turned off")}</span>) },
            { key: "owner", label: t("Started by"), cell: (g) => <bdi>{g.owner || "—"}</bdi> },
            { key: "members", label: t("Members"), cell: (g) => <>{g.members}{g.goal && <span className="ms-3 text-muted-foreground">{t("{joined} of {goal} friends are in", g.goal)}</span>}{g.waiting > 0 && <span className="ms-3"><Alert>{t("{count} waiting to join", { count: g.waiting })}</Alert></span>}</> },
            { key: "created", label: t("Created"), cell: (g) => <span className="whitespace-nowrap">{day(g.created)}</span> },
          ]} />
        ) : <Nothing>{t("No groups yet.")}</Nothing>}
      </Section>
    </div>
  );
}
