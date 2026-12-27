import React, { useState } from "react";
import { Loader2, MailCheck, MessageCircle } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { WhatsAppCodeStep, WhatsAppLinkStep } from "@/components/WhatsAppSignIn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/api/client";
import { afterSignIn, connectUrl } from "@/lib/whatsappLink";
import { rememberNext, signInUrl, signsInByLink } from "@/lib/whatsappSignIn";
import { lang, rich, t, tServer } from "@/i18n";

// Sign in: with WhatsApp (WhatsAppSignIn.jsx), with Google, or with a 6-digit code by email.
// Existing users land on their existing data because accounts are matched by email.
function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next") || "/dashboard";
  try {
    const url = new URL(next, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

// ?with=whatsapp: they already chose WhatsApp, on the page they came from (SignInToo).
const firstStep = () => {
  if (new URLSearchParams(window.location.search).get("with") !== "whatsapp") return "email";
  return signsInByLink() ? "wa_link" : "wa_code";
};

export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState(firstStep); // email | code | wa_link | wa_code
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const wanted = safeNext();
  const next = afterSignIn(wanted);
  // On their way to connect WhatsApp to a Google or email account, so signing in with
  // WhatsApp would only open the other one.
  const connecting = wanted.startsWith("/connect-whatsapp");

  const sendCode = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      // `data` is only used for new accounts: it sets the language of their first email.
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + next, data: { language: lang } },
    });
    setBusy(false);
    if (error) return setError(tServer(error.message));
    setStep("code");
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) return setError(tServer(error.message));
    window.location.replace(next);
  };

  const google = async () => {
    setError("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + next },
    });
    if (error) setError(tServer(error.message));
  };

  const whatsApp = (e) => {
    if (signsInByLink()) {
      rememberNext(wanted);
      setStep("wa_link"); // the link itself opens WhatsApp
    } else {
      e.preventDefault();
      setStep("wa_code");
    }
  };

  const back = () => setStep("email");
  if (step === "wa_link") return <WhatsAppLinkStep onCode={() => setStep("wa_code")} onBack={back} />;
  if (step === "wa_code") {
    return <WhatsAppCodeStep next={wanted} onBack={back}
      onHaveAccount={() => window.location.assign(`/login?next=${encodeURIComponent(connectUrl(wanted))}`)} />;
  }

  return (
    <AuthLayout
      icon={step === "email" ? null : MailCheck}
      title={step === "email" ? t("Welcome to Shelf") : t("Check your email")}
      subtitle={step === "email"
        ? (connecting ? t("Sign in with the Google account or email you use on Shelf. Then we'll connect your WhatsApp.") : t("Sign in or create your account. No password needed."))
        : <>{rich("We sent a sign-in code to <0>{email}</0>. Enter it below.", { email }, [<span className="font-medium text-foreground" />])}</>}
    >
      {step === "email" ? (
        <div className="space-y-5">
          {!connecting && (
            <Button className="w-full h-12 rounded-xl text-[15px] gap-3" asChild>
              <a href={signInUrl()} target="_blank" rel="noopener noreferrer" onClick={whatsApp}>
                <MessageCircle className="w-5 h-5" aria-hidden="true" /> {t("Continue with WhatsApp")}
              </a>
            </Button>
          )}
          <Button type="button" variant="outline" className="w-full h-12 rounded-xl bg-card text-[15px] gap-3" onClick={google}>
            <GoogleIcon /> {t("Continue with Google")}
          </Button>
          <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
            <div className="h-px flex-1 bg-border" /> {t("or")} <div className="h-px flex-1 bg-border" />
          </div>
          <form onSubmit={sendCode} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">{t("Email address")}</Label>
              <Input id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
                className="h-12 rounded-xl bg-card text-base" />
            </div>
            <Button type="submit" variant={connecting ? "default" : "outline"} className={`w-full h-12 rounded-xl text-[15px] ${connecting ? "" : "bg-card"}`} disabled={busy || !email}>
              {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}{t("Email me a code")}
            </Button>
          </form>
          {!connecting && <p className="text-sm text-muted-foreground">
            {t("New here? Pick any of these. We'll set up your shelf when you sign in for the first time.")}
          </p>}
        </div>
      ) : (
        <form onSubmit={verify} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="code">{t("Sign-in code")}</Label>
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••"
              className="h-14 rounded-xl bg-card text-center text-2xl font-semibold tracking-[0.5em]" />
          </div>
          <Button type="submit" className="w-full h-12 rounded-xl text-[15px]" disabled={busy || code.length < 6}>
            {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}{t("Sign in")}
          </Button>
          <div className="flex justify-between text-sm pt-1">
            <button type="button" className="text-muted-foreground hover:text-foreground min-h-[44px]" onClick={() => { setStep("email"); setCode(""); }}>
              {t("← Different email")}
            </button>
            <button type="button" className="text-primary font-medium hover:underline min-h-[44px]" onClick={sendCode} disabled={busy}>
              {t("Resend code")}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{t("Can't find it? Check your spam folder for an email from hello@shelf.is.")}</p>
        </form>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
    </AuthLayout>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
    </svg>
  );
}
