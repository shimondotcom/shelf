import React, { useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/api/base44Client";

// Same sign-in experience as Base44: email a 6-digit code, or continue with Google.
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

export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const next = safeNext();

  const sendCode = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + next },
    });
    setBusy(false);
    if (error) return setError(error.message);
    setStep("code");
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) return setError(error.message);
    window.location.replace(next);
  };

  const google = async () => {
    setError("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + next },
    });
    if (error) setError(error.message);
  };

  return (
    <AuthLayout
      icon={BookOpen}
      title="Sign in to Shelf"
      subtitle={step === "email" ? "Lend and borrow books with friends" : `We sent a 6-digit code to ${email}`}
    >
      {step === "email" ? (
        <div className="space-y-4">
          <Button type="button" variant="outline" className="w-full h-11" onClick={google}>
            Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" /> or <div className="h-px flex-1 bg-border" />
          </div>
          <form onSubmit={sendCode} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <Button type="submit" className="w-full h-11" disabled={busy || !email}>
              {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Email me a code
            </Button>
          </form>
        </div>
      ) : (
        <form onSubmit={verify} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="code">Code</Label>
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456"
              className="text-center text-lg tracking-[0.4em]" />
          </div>
          <Button type="submit" className="w-full h-11" disabled={busy || code.length < 6}>
            {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Sign in
          </Button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => { setStep("email"); setCode(""); }}>
              Use a different email
            </button>
            <button type="button" className="text-muted-foreground hover:text-foreground" onClick={sendCode} disabled={busy}>
              Resend code
            </button>
          </div>
        </form>
      )}
      {error && <p className="mt-4 text-sm text-destructive text-center">{error}</p>}
    </AuthLayout>
  );
}
