import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { INVITES } from "@/lib/inviteOnly";
import { t, tn } from "@/i18n";
import { day, Nothing, Section, Table } from "./parts";

// The waitlist and everyone's invites, while Shelf is invite-only (manageInvites).
export default function Invites({ waitlist, reload }) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const run = async (key, payload, done) => {
    setBusy(key);
    setNote("");
    try {
      const { data } = await api.functions.invoke("manageInvites", payload);
      setNote(done(data));
      await reload();
    } catch (e) {
      setNote(e.message);
    }
    setBusy("");
  };

  const letIn = (p) => run(p.id, { action: "let_in", user_id: p.id }, ({ told }) =>
    (told ? t("{name} is in, and has been told.", { name: p.name }) : t("{name} is in, but couldn't be sent a message.", { name: p.name })));

  const refillAll = async () => {
    const ok = await confirm({
      title: t("Refill everyone's invites?"),
      description: t("Everyone with fewer than {count} goes back to {count}. Nobody is sent a message.", { count: INVITES }),
      confirmText: t("Refill"),
    });
    if (ok) await run("refill", { action: "refill" }, ({ refilled }) => tn(refilled, "Refilled for {count} person.", "Refilled for {count} people."));
  };

  return (
    <Section title={t("Waitlist")} note={t("Shelf is invite-only. Letting someone in sends them a message.")}>
      {waitlist.length ? (
        <Table
          rows={waitlist}
          columns={[
            { key: "name", label: t("Name"), cell: (p) => (
              <div className="min-w-[160px]">
                <div className="font-medium"><bdi>{p.name}</bdi></div>
                <div className="text-xs text-muted-foreground"><bdi>{p.email && p.email !== p.name ? p.email : p.whatsapp ? "WhatsApp" : ""}</bdi></div>
              </div>
            ) },
            { key: "joined", label: t("Waiting since"), cell: (p) => <span className="whitespace-nowrap">{day(p.joined)}</span> },
            { key: "invited_by", label: t("Invited by"), cell: (p) => <bdi>{p.invited_by || "—"}</bdi> },
            { key: "action", label: "", cell: (p) => (
              <Button size="sm" disabled={!!busy} onClick={() => letIn(p)}>
                {busy === p.id && <Loader2 className="w-3.5 h-3.5 me-1.5 animate-spin" />}{t("Let in")}
              </Button>
            ) },
          ]}
        />
      ) : <Nothing>{t("Nobody is waiting.")}</Nothing>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="outline" disabled={!!busy} onClick={refillAll}>
          {busy === "refill" && <Loader2 className="w-3.5 h-3.5 me-1.5 animate-spin" />}{t("Refill everyone's invites")}
        </Button>
        {note && <p role="status" className="text-sm text-muted-foreground">{note}</p>}
      </div>
    </Section>
  );
}
