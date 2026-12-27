import { useState } from "react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { Nothing, Panel, Section } from "./parts";

// Meta has to approve the wording of what Dewey sends first. A new number or new wording
// starts from nothing, so this sends whatever is missing.
export default function Templates() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async (submit) => {
    setBusy(true);
    setError("");
    try {
      setRows((await api.functions.invoke("syncWhatsAppTemplates", { submit })).data.templates);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  return (
    <Section title={t("WhatsApp alert wording")} note={t("Meta approves it before Dewey can write to someone first")}>
      <div className="flex flex-wrap gap-2 mb-3">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => load(false)}>{t("Check status")}</Button>
        <Button size="sm" disabled={busy} onClick={() => load(true)}>{t("Send missing ones for approval")}</Button>
      </div>
      {error && <p className="text-sm text-destructive mb-3">{error}</p>}
      {busy && <Nothing>{t("This can take a minute…")}</Nothing>}
      {!busy && rows && (
        <Panel className="divide-y divide-border">
          {rows.map(({ name, status, category, rejection_reason: reason, error: failed }) => (
            <div key={name} dir="ltr" className="flex flex-wrap justify-between gap-x-4 px-4 py-2 text-sm">
              <span className="min-w-0 break-words">{name}</span>
              <span className="text-muted-foreground">{[status, category.toLowerCase(), reason, failed].filter(Boolean).join(" · ")}</span>
            </div>
          ))}
        </Panel>
      )}
    </Section>
  );
}
