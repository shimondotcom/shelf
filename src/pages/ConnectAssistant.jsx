// /oauth/authorize?client_id=…: where an AI assistant such as Muse sends someone who is
// connecting it to their Shelf (server/assistants.js).
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Plug } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { shownEmail } from "@/lib/personName";
import { t } from "@/i18n";

const invoke = async (body) => (await api.functions.invoke("connectAssistant", body)).data;

export default function ConnectAssistant() {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const [ask] = useState(() => Object.fromEntries(new URLSearchParams(window.location.search)));
  const [assistant, setAssistant] = useState(null); // { name, company }
  const [problem, setProblem] = useState(""); // "", "link" or "error"
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const check = useCallback(async () => {
    setProblem("");
    try {
      setAssistant(await invoke({ action: "check", ask }));
    } catch (e) {
      console.error("Could not check the assistant", e);
      setProblem(e.status === 400 ? "link" : "error");
    }
  }, [ask]);

  useEffect(() => {
    if (isLoadingAuth || started.current) return;
    started.current = true;
    if (isAuthenticated) check();
    else api.auth.redirectToLogin(window.location.pathname + window.location.search);
  }, [isLoadingAuth, isAuthenticated, check]);

  const answer = async (action) => {
    setBusy(true);
    setProblem("");
    try {
      window.location.assign((await invoke({ action, ask })).url);
    } catch (e) {
      console.error("Could not answer the assistant", e);
      setProblem("error");
      setBusy(false);
    }
  };

  if (!assistant && problem) {
    return (
      <AuthLayout icon={Plug} title={t("Can't connect")}
        subtitle={problem === "link" ? t("This link isn't right. Start again from the assistant.") : t("Something went wrong. Please try again.")}>
        {problem === "error" && <Button className="w-full h-12 rounded-xl text-[15px]" onClick={check}>{t("Try again")}</Button>}
      </AuthLayout>
    );
  }

  if (!assistant) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center" role="status" aria-label={t("Loading…")}>
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  const { name, company } = assistant;
  // An account made on WhatsApp has only a made-up address, so its name has to do.
  const signedInAs = shownEmail(user.email) || shownEmail(user.full_name);
  return (
    <AuthLayout icon={Plug} title={t("Connect {name} to your Shelf?", { name })} subtitle={signedInAs && t("You're signed in as {email}.", { email: signedInAs })}>
      <ul className="space-y-3 text-[15px] list-disc ps-5">
        <li>{t("It can search the books your friends and groups lend, and see who has them. {company} gets those titles, authors and names.", { company })}</li>
        <li>{t("It can ask to borrow a book for you. It should always check with you first.")}</li>
        <li>{t("It can't see anyone's email address, phone number or where they live, or change your shelf.")}</li>
      </ul>
      <div className="mt-8 space-y-3">
        <Button className="w-full h-12 rounded-xl text-[15px]" onClick={() => answer("allow")} disabled={busy}>{t("Allow")}</Button>
        <Button variant="ghost" className="w-full h-11 rounded-xl text-muted-foreground" onClick={() => answer("refuse")} disabled={busy}>{t("Cancel")}</Button>
        {problem && <p role="alert" className="text-sm text-destructive text-center">{t("Something went wrong. Please try again.")}</p>}
        <p className="text-xs text-muted-foreground text-center">{t("It stays connected for 90 days. You can disconnect it on your Profile page at any time.")}</p>
      </div>
    </AuthLayout>
  );
}
