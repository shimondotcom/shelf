// The WhatsApp steps of the sign-in page. A phone gets a link from Dewey to tap; a computer
// shows a QR code and takes the six digits he texts back (server/signIn.js says why).
import { useEffect, useState } from "react";
import { Loader2, MessageCircle, Sparkles } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import QrCode from "@/components/QrCode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/api/client";
import { currentRequest, finishSignIn, signInUrl } from "@/lib/whatsappSignIn";
import { t, tServer } from "@/i18n";

const BIG = "w-full h-12 rounded-xl text-[15px]";

// Shelf added to an iPhone's home screen keeps its own sign-in, and a link from WhatsApp
// opens in the browser instead, so there the code is the one that works.
export const signsInByLink = () =>
  window.matchMedia("(max-width: 767px)").matches && !window.matchMedia("(display-mode: standalone)").matches;

const Back = ({ onClick }) => (
  <button type="button" className="text-sm text-muted-foreground hover:text-foreground min-h-[44px]" onClick={onClick}>
    {t("← Other ways to sign in")}
  </button>
);

export function WhatsAppLinkStep({ onCode, onBack }) {
  return (
    <AuthLayout icon={MessageCircle} title={t("Check WhatsApp")}
      subtitle={t("Press send in WhatsApp, then tap the link Dewey sends you. It signs you in.")}>
      <div className="space-y-3">
        <Button className={`${BIG} gap-2`} asChild>
          <a href={signInUrl()} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Open WhatsApp again")}</a>
        </Button>
        <Button variant="outline" className={BIG} onClick={onCode}>{t("Use a code instead")}</Button>
        <Back onClick={onBack} />
      </div>
    </AuthLayout>
  );
}

export function WhatsAppCodeStep({ next, onBack, onHaveAccount }) {
  const [request, setRequest] = useState(null);
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newShelf, setNewShelf] = useState(null); // the token, while we ask if they're new

  useEffect(() => {
    currentRequest().then(setRequest, (e) => {
      console.error("Could not start signing in with WhatsApp", e);
      setError(t("Something went wrong. Please try again."));
    });
  }, []);

  const signIn = async (token) => {
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "magiclink" });
    if (!error) return window.location.replace(next);
    setBusy(false);
    setNewShelf(null);
    // That code is used up, so the next message needs a new one.
    setRequest(await currentRequest());
    setDigits("");
    setError(tServer(error.message));
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await finishSignIn(digits);
      if (res.status === "ok" && !res.is_new) return await signIn(res.token_hash);
      if (res.status === "ok") setNewShelf(res.token_hash);
      else {
        setDigits("");
        setError(res.status === "wrong"
          ? t("That code isn't right. Check Dewey's last message.")
          : t("That code has expired. Send Dewey the message again to get a new one."));
      }
    } catch (e) {
      console.error("Could not sign in with WhatsApp", e);
      setError(t("Something went wrong. Please try again."));
    }
    setBusy(false);
  };

  if (newShelf) {
    return (
      <AuthLayout icon={Sparkles} title={t("Is this your first time on Shelf?")}
        subtitle={t("This number is new here, so we made it a new shelf. If you already use Shelf with Google or email, sign in that way and your number joins that shelf.")}>
        <div className="space-y-3">
          <Button className={BIG} disabled={busy} onClick={() => signIn(newShelf)}>
            {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}{t("Start my new shelf")}
          </Button>
          <Button variant="outline" className={BIG} disabled={busy} onClick={onHaveAccount}>{t("I already have a shelf")}</Button>
        </div>
      </AuthLayout>
    );
  }

  const url = request && signInUrl(request);
  return (
    <AuthLayout icon={MessageCircle} title={t("Sign in with WhatsApp")}
      subtitle={t("Send Dewey, Shelf's librarian, the message we've written for you. He texts back a 6-digit code to type here.")}>
      <div className="space-y-5">
        {url && (
          <>
            <div className="hidden md:flex items-center gap-5 rounded-2xl border border-border bg-card p-4">
              <QrCode value={url} label={t("QR code that opens WhatsApp")} className="w-36 h-36 shrink-0 rounded-lg" />
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>{t("Scan this with your phone's camera, then press send in WhatsApp.")}</p>
                <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block underline underline-offset-4 hover:text-foreground">
                  {t("Open WhatsApp on this computer")}
                </a>
              </div>
            </div>
            <Button variant="outline" className={`${BIG} gap-2 md:hidden`} asChild>
              <a href={url} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Open WhatsApp and send")}</a>
            </Button>
          </>
        )}
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="digits">{t("Code from Dewey")}</Label>
            <Input id="digits" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
              value={digits} onChange={(e) => setDigits(e.target.value.replace(/\D/g, ""))} placeholder="••••••"
              className="h-14 rounded-xl bg-card text-center text-2xl font-semibold tracking-[0.5em]" />
          </div>
          <Button type="submit" className={BIG} disabled={busy || digits.length < 6}>
            {busy && <Loader2 className="w-4 h-4 me-2 animate-spin" />}{t("Sign in")}
          </Button>
        </form>
        {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
        <Back onClick={onBack} />
      </div>
    </AuthLayout>
  );
}
