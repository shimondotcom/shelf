import { Fragment, useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useOnReturn } from "@/hooks/useOnReturn";
import { t, tn } from "@/i18n";

const pagesText = (n) => tn(n, "{count} page", "{count} pages");
const daysText = (n) => tn(n, "{count} day", "{count} days");

function Person({ person, most, busy, onClap }) {
  const name = person.name || t("A member");
  return (
    <li className={`flex items-center gap-4 px-4 py-3.5 ${person.isMe ? "bg-primary/5" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-sm font-medium break-words min-w-0">
            <bdi>{name}</bdi>
            {person.isMe && <span className="text-muted-foreground font-normal"> {t("(you)")}</span>}
          </p>
          <p className="text-sm text-muted-foreground whitespace-nowrap">
            {person.pages > 0 && <><span className="font-medium text-foreground">{pagesText(person.pages)}</span> · </>}
            {person.days ? daysText(person.days) : t("Nothing yet")}
          </p>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-secondary overflow-hidden" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${most ? (person.pages / most) * 100 : 0}%` }} />
        </div>
        {person.books?.length > 0 && (
          <p className="mt-1.5 text-xs text-muted-foreground break-words">
            📖 {person.books.map((title, i) => <Fragment key={title}>{i > 0 && " · "}<bdi>{title}</bdi></Fragment>)}
          </p>
        )}
      </div>
      {person.isMe ? (
        <span className="shrink-0 w-16 text-center text-sm text-muted-foreground">{person.claps > 0 && <>👏 {person.claps}</>}</span>
      ) : (
        <button
          type="button"
          disabled={busy}
          aria-pressed={person.clapped}
          aria-label={t("Cheer for {name}", { name })}
          onClick={() => onClap(person)}
          className={`shrink-0 w-16 rounded-full border py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${person.clapped ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
        >
          👏 {person.claps || ""}
        </button>
      )}
    </li>
  );
}

// How much people in the group read this past week. Only those who joined are on it or see it.
export default function GroupReading({ groupId }) {
  const confirm = useConfirm();
  const [board, setBoard] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const call = useCallback(async (change = {}) => {
    try {
      const { data } = await api.functions.invoke("groupReading", { group_id: groupId, ...change });
      setBoard(data);
      setError("");
    } catch (e) {
      setError(e?.response?.data?.error || t("Something went wrong. Please try again."));
    }
  }, [groupId]);
  useEffect(() => { call(); }, [call]);
  useOnReturn(call);

  const act = async (action, member_id) => {
    setBusy(true);
    await call({ action, member_id });
    setBusy(false);
  };

  const leave = async () => {
    if (await confirm({ title: t("Leave the reading board?"), confirmText: t("Leave the board") })) act("leave");
  };

  const problem = error && <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!board) return problem || <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;

  if (!board.joined) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div>
          <h2 className="font-fraunces text-xl font-medium">{t("Read together")} 📚</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("See how much each of you read in the last 7 days, and cheer each other on.")}</p>
        </div>
        <Button disabled={busy} onClick={() => act("join")}>{t("Join the reading board")}</Button>
        <p className="text-xs text-muted-foreground">
          {board.count > 0 && <>{tn(board.count, "{count} person is on it.", "{count} people are on it.")} </>}
          {t("Only people on the board see it: your name, how many pages and days you read, and your 👏. Your books stay private unless you choose to show them.")}
        </p>
        {problem}
      </div>
    );
  }

  const most = Math.max(...board.people.map((p) => p.pages));
  return (
    <div className="space-y-4">
      <h2 className="text-sm font-medium">{t("Last 7 days")}</h2>
      <ul className="divide-y divide-border border border-border rounded-xl bg-card overflow-hidden">
        {board.people.map((p) => (
          <Person key={p.id} person={p} most={most} busy={busy} onClap={(who) => act(who.clapped ? "unclap" : "clap", who.id)} />
        ))}
      </ul>
      {board.people.length === 1 && <p className="text-sm text-muted-foreground">{t("You're the first one here. Others in the group can join from this page.")}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2.5 text-sm">
          <Switch checked={board.showBook} disabled={busy} onCheckedChange={(on) => act(on ? "show_book" : "hide_book")} />
          {t("Show the books I'm reading")}
        </label>
        <Button variant="ghost" size="sm" className="px-0 text-muted-foreground hover:bg-transparent" disabled={busy} onClick={leave}>{t("Leave the board")}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("Pages count from the page you tell Dewey or set on your shelf. Nobody sees which page you're on.")}</p>
      {problem}
    </div>
  );
}
