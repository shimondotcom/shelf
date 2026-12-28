import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { SettingRow } from "@/components/profile/SettingRow";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const invoke = async (body) => (await api.functions.invoke("connectAssistant", body)).data.assistants;

// The AI assistants connected to this account, on the Profile page, and the way to connect one.
export default function AssistantRows() {
  const [assistants, setAssistants] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    invoke({ action: "list" }).then(setAssistants).catch((e) => console.error("Could not load the connected assistants", e));
  }, []);

  const disconnect = async (id) => {
    setBusy(true);
    setError("");
    try {
      setAssistants(await invoke({ action: "disconnect", id }));
    } catch (e) {
      console.error("Could not disconnect the assistant", e);
      setError(t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SettingRow title={t("Connect Muse or Claude")} note={t("Find your friends' books from Muse or Claude.")}>
        <Button asChild variant="outline" size="sm"><Link to="/assistants">{t("How to connect")}</Link></Button>
      </SettingRow>
      {assistants.map(({ id, name }) => (
        <SettingRow key={id} title={name} note={t("Connected to your Shelf. It can search your friends' books and ask to borrow them for you.")} error={error}>
          <Button variant="outline" size="sm" onClick={() => disconnect(id)} disabled={busy}>{t("Disconnect")}</Button>
        </SettingRow>
      ))}
    </>
  );
}
