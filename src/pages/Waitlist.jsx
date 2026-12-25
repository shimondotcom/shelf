import { useEffect, useState } from "react";
import { Hourglass, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import DeleteAccount from "@/components/profile/DeleteAccount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { connectUrl, isPhoneOnly } from "@/lib/whatsappLink";
import { t } from "@/i18n";

const problem = ({ reason, name }) => {
  if (reason === "no_invites") return t("{name}'s invites have run out for now, so you're still on the waitlist.", { name });
  if (reason === "removed") return t("You can't join {name} with this link. Ask one of its admins to add you.", { name });
  return t("That invite link doesn't work anymore. Ask for a new one.");
};

// What someone sees after signing in while Shelf is invite-only and nobody has let them in
// (functions/shared/inviteOnly.ts). An invitation by email lets them in by itself.
export default function Waitlist() {
  const { user, logout } = useAuth();
  const [checking, setChecking] = useState(true);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.functions.invoke("checkInvite", {})
      .then(({ data }) => { if (data.in) window.location.reload(); else setChecking(false); })
      .catch((e) => { console.error("Could not check for an invitation", e); setChecking(false); });
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.functions.invoke("checkInvite", { code });
      if (data.in) return window.location.assign("/dashboard");
      setError(problem(data));
    } catch (err) {
      console.error("Could not use the invite", err);
      setError(t("Something went wrong. Please try again."));
    }
    setBusy(false);
  };

  if (checking) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center" role="status" aria-label={t("Loading…")}>
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <AuthLayout icon={Hourglass} title={t("Shelf is invite-only for now")}
      subtitle={t("You're on the waitlist, and we'll tell you when there's room. If a friend sent you an invite, paste it here to come in right away.")}>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="invite">{t("Invite link or code")}</Label>
          <Input id="invite" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} required value={code}
            onChange={(e) => setCode(e.target.value)} placeholder="shelf.is/join/…" className="h-12 rounded-xl bg-card text-base" />
        </div>
        <Button type="submit" className="w-full h-12 rounded-xl text-[15px]" disabled={busy || !code.trim()}>
          {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}{t("Use my invite")}
        </Button>
        {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      </form>
      <div className="mt-6 flex flex-wrap gap-x-6 text-sm text-muted-foreground">
        {!isPhoneOnly(user) && (
          <a href={connectUrl("/dashboard")} className="min-h-[44px] inline-flex items-center underline underline-offset-4 hover:text-foreground">
            {t("Already use Shelf on WhatsApp? Connect it")}
          </a>
        )}
        <button type="button" onClick={() => logout()} className="min-h-[44px] underline underline-offset-4 hover:text-foreground">{t("Sign out")}</button>
      </div>
      <div className="-ms-5"><DeleteAccount /></div>
    </AuthLayout>
  );
}
