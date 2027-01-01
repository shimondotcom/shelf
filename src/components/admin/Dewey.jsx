import { Check } from "lucide-react";
import { t } from "@/i18n";
import { Nothing, Tile, Panel, Section } from "./parts";
import Templates from "./Templates";

// [["the words", how many times], …]
function Said({ title, note, rows }) {
  return (
    <Section title={title} note={note}>
      {rows.length === 0 ? <Nothing>{t("None in this period.")}</Nothing> : (
        <Panel className="divide-y divide-border">
          {rows.map(([words, n]) => (
            <div key={words} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
              <span dir="auto" className="min-w-0 break-words line-clamp-4">{words}</span>
              {n > 1 && <span className="text-muted-foreground">×{n}</span>}
            </div>
          ))}
        </Panel>
      )}
    </Section>
  );
}

// Ideas still open, then those that were built or answered.
function Ideas({ open, settled }) {
  return (
    <Section title={t("Ideas")} note={t("Things people want that he can't do yet")}>
      {open.length + settled.length === 0 ? <Nothing>{t("None in this period.")}</Nothing> : (
        <Panel className="divide-y divide-border">
          {open.map(([words, n]) => (
            <div key={words} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
              <span dir="auto" className="min-w-0 break-words line-clamp-4">{words}</span>
              {n > 1 && <span className="text-muted-foreground">×{n}</span>}
            </div>
          ))}
          {settled.map(({ said, note }) => (
            <div key={said} className="px-4 py-2.5 text-sm text-muted-foreground">
              <div dir="auto" className="break-words line-clamp-4">{said}</div>
              <div className="flex items-start gap-1.5 mt-1 text-xs">
                <Check className="w-3.5 h-3.5 mt-px text-primary shrink-0" />
                <span dir="auto">{note || t("Looked into")}</span>
              </div>
            </div>
          ))}
        </Panel>
      )}
    </Section>
  );
}

// What people told him to do better, and what the read-through of his chats did about it.
function Mistakes({ rows }) {
  return (
    <Section title={t("What he got wrong")} note={t("What people told him to do better")}>
      {rows.length === 0 ? <Nothing>{t("None in this period.")}</Nothing> : (
        <Panel className="divide-y divide-border">
          {rows.map(({ id, said, reviewed, note }) => (
            <div key={id} className="px-4 py-2.5 text-sm">
              <div dir="auto" className="break-words line-clamp-4">{said}</div>
              <div className="flex items-start gap-1.5 mt-1 text-xs text-muted-foreground">
                {reviewed && <Check className="w-3.5 h-3.5 mt-px text-primary shrink-0" />}
                <span dir="auto">{reviewed ? note || t("Looked into") : t("Not looked into yet")}</span>
              </div>
            </div>
          ))}
        </Panel>
      )}
    </Section>
  );
}

// How well he reads photos of whole shelves, from the spines.
function Shelves({ s }) {
  return (
    <Section title={t("Photos of whole shelves")} note={t("Read from the spines, and added only after a yes")}>
      {!s.photos && !s.videos ? <Nothing>{t("None in this period.")}</Nothing> : (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <Tile label={t("Photos")} value={s.photos} note={s.videos ? t("and {n} videos he can't read", { n: s.videos }) : undefined} />
          <Tile label={t("Books he read")} value={s.read} />
          <Tile label={t("Couldn't read")} value={s.unread} />
          <Tile label={t("Put on shelves")} value={s.added} />
          <Tile label={t("Corrected")} value={s.fixed} />
          <Tile label={t("Left out")} value={s.left} />
        </div>
      )}
    </Section>
  );
}

export default function Dewey({ dewey: d, mistakes, video }) {
  return (
    <div className="space-y-8">
      <div>
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <Tile label={t("People")} value={d.people} />
          <Tile label={t("Messages")} value={d.messages} />
          <Tile label={t("Books looked for")} value={d.searches} note={t("{n} found", { n: d.found })} />
          <Tile label={t("Asked to borrow")} value={d.requests} note={t("{n} of {total} suggestions", { n: d.taken, total: d.suggested })} />
          <Tile label={t("Errors")} value={d.failed} />
          <Tile label={t("Video opened")} value={video} />
        </div>
        <p className="text-xs text-muted-foreground mt-2">{t("Counted the same way as Monday's email. Nobody is named.")}</p>
      </div>
      {d.shelves && <Shelves s={d.shelves} />}
      <div className="grid lg:grid-cols-2 gap-8">
        <Mistakes rows={mistakes} />
        <Ideas open={d.ideas} settled={d.settled} />
        <Said title={t("Messages he didn't understand")} rows={d.unclear} />
        <Said title={t("Books nobody had")} rows={d.missing} />
      </div>
      <Templates />
    </div>
  );
}
