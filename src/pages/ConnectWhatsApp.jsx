// /connect-whatsapp?next=… — the step after signing in with Google or email. Without it,
// someone who later texts Dewey would get a second, empty shelf. They send Dewey a
// one-time code, which proves the number is theirs, so there's no number to type.
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, MessageCircle } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import QrCode from "@/components/QrCode";
import { Button } from "@/components/ui/button";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { DEWEY_PHONE } from "@/lib/dewey";
import { getWhatsAppLink, maskPhone, skipWhatsAppStep, startWhatsAppLink, wantsWhatsAppStep, whatsAppUrl } from "@/lib/whatsappLink";
import { rich, t } from "@/i18n";

const POLL_MS = 3000;

function readNext() {
  const raw = new URLSearchParams(window.location.search).get("next") || "/dashboard";
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

export default function ConnectWhatsApp() {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const [next] = useState(readNext);
  // Opened from the profile or dashboard: show it even if they skipped the step before.
  const [asked] = useState(() => new URLSearchParams(window.location.search).has("again"));
  const [view, setView] = useState("loading"); // loading | send | confirm | linked | error
  const [code, setCode] = useState(null); // { code, expires_at }
  const [phone, setPhone] = useState("");
  const [skipping, setSkipping] = useState(false);
  const started = useRef(false);

  const leave = useCallback(() => window.location.replace(next), [next]);

  const newCode = useCallback(async () => {
    setCode(await startWhatsAppLink());
    setView("send");
  }, []);

  const load = useCallback(async () => {
    setView("loading");
    try {
      const link = await getWhatsAppLink();
      if (!link.available || link.status === "linked") return leave();
      if (link.status === "confirm") return setView("confirm");
      await newCode();
    } catch (e) {
      console.error("Could not start connecting WhatsApp", e);
      setView("error");
    }
  }, [leave, newCode]);

  useEffect(() => {
    if (isLoadingAuth || started.current) return;
    if (!isAuthenticated) {
      // Come back to this step, also for someone who skipped it before.
      api.auth.redirectToLogin(asked ? window.location.pathname + window.location.search : next);
      return;
    }
    started.current = true;
    if (!asked && !wantsWhatsAppStep(user)) leave();
    else load();
  }, [isLoadingAuth, isAuthenticated, user, asked, next, leave, load]);

  // Wait for the message to arrive. Also checks when they come back from WhatsApp.
  useEffect(() => {
    if (view !== "send" && view !== "confirm") return;
    let busy = false;
    let stopped = false;
    const check = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const link = await getWhatsAppLink();
        if (stopped) return;
        if (link.status === "linked") {
          setPhone(link.phone);
          setView("linked");
        } else if (link.status === "confirm") setView("confirm");
        else if (link.status === "none" || (code && new Date(code.expires_at) < new Date())) await newCode();
      } catch (e) {
        console.error("Could not check the WhatsApp connection", e);
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [view, code, newCode]);

  // From the button in an email, on a phone: go straight to the chat. Only once, so coming
  // back to this page doesn't open it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (view !== "send" || !code || !url.searchParams.has("open")) return;
    url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url);
    if (window.matchMedia("(max-width: 767px)").matches) window.location.href = whatsAppUrl(code.code);
  }, [view, code]);

  const skip = async () => {
    setSkipping(true);
    await skipWhatsAppStep().catch((e) => console.error("Could not save the choice", e));
    leave();
  };

  if (view === "loading") {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center" role="status" aria-label={t("Loading…")}>
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
      </div>
    );
  }

  if (view === "linked") {
    return (
      <AuthLayout icon={CheckCircle2} title={t("You're connected")}
        subtitle={rich("Text Dewey from <0>{phone}</0> and everything lands on this shelf.", { phone: maskPhone(phone) }, [<span dir="ltr" className="font-medium text-foreground whitespace-nowrap" />])}>
        <Button className="w-full h-12 rounded-xl text-[15px]" onClick={leave}>{t("Continue")}</Button>
      </AuthLayout>
    );
  }

  const skipButton = (
    <Button variant="ghost" className="w-full h-11 rounded-xl text-muted-foreground" onClick={skip} disabled={skipping}>
      {t("Skip, or I don't use WhatsApp")}
    </Button>
  );

  if (view === "error") {
    return (
      <AuthLayout icon={MessageCircle} title={t("Connect your WhatsApp")} subtitle={t("Something went wrong. Try again, or skip this for now.")}>
        <div className="space-y-3">
          <Button className="w-full h-12 rounded-xl text-[15px]" onClick={load}>{t("Try again")}</Button>
          {skipButton}
        </div>
      </AuthLayout>
    );
  }

  if (view === "confirm") {
    return (
      <AuthLayout icon={MessageCircle} title={t("Dewey has a question")}
        subtitle={t("This number already has a Shelf account. Answer Dewey in WhatsApp to finish connecting.")}>
        <div className="space-y-3">
          <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground py-3">
            <Loader2 className="w-4 h-4 animate-spin" /> {t("Waiting for your answer…")}
          </p>
          <Button variant="outline" className="w-full h-12 rounded-xl text-[15px]" onClick={() => newCode().catch(() => setView("error"))}>{t("Start over")}</Button>
          {skipButton}
        </div>
      </AuthLayout>
    );
  }

  const url = whatsAppUrl(code.code);
  return (
    <AuthLayout icon={MessageCircle} title={t("Connect your WhatsApp")}
      subtitle={t("Then you can add books by texting photos to Dewey, Shelf's librarian. Send him the message we've written for you, and your number is connected to this shelf.")}>
      <div className="space-y-3">
        <div className="hidden md:flex items-center gap-5 rounded-2xl border border-border bg-card p-4">
          <QrCode value={url} label={t("QR code that opens WhatsApp")} className="w-36 h-36 shrink-0 rounded-lg" />
          <p className="text-sm text-muted-foreground">{t("Scan this with your phone's camera, then press send in WhatsApp.")}</p>
        </div>
        <Button className="w-full h-12 rounded-xl text-[15px] gap-2 md:hidden" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Open WhatsApp and send")}</a>
        </Button>
        <Button variant="outline" className="hidden md:flex w-full h-12 rounded-xl text-[15px] gap-2" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Open WhatsApp on this computer")}</a>
        </Button>
        {skipButton}
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground pt-2">
          <Loader2 className="w-4 h-4 animate-spin" /> {t("Waiting for your message…")}
        </p>
        <p className="text-xs text-muted-foreground text-center">
          {t("Dewey will also message you there about borrow requests and due dates. Text STOP any time to turn that off.")}{" "}
          {t("You can switch to WhatsApp only or email only in your profile.")}
        </p>
        <p className="text-xs text-muted-foreground text-center">
          {rich("Or text <0>{code}</0> to <1>{phone}</1>. Book owners see your number when you ask to borrow.", { code: code.code, phone: DEWEY_PHONE }, [
            <span dir="ltr" className="font-mono font-medium text-foreground select-all whitespace-nowrap" />,
            <span dir="ltr" className="font-medium text-foreground whitespace-nowrap" />,
          ])}
        </p>
      </div>
    </AuthLayout>
  );
}
