import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Maximize, Printer } from "lucide-react";
import { api } from "@/api/client";
import { LogoMark } from "@/components/brand/Logo";
import QrCode from "@/components/QrCode";
import GroupPhoto from "@/components/groups/GroupPhoto";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const CHECK_EVERY = 60 * 1000;

// A group's QR code to put on a screen or print. It's the group's WhatsApp link, so whoever
// scans it and presses send is in at once. The screen may hang somewhere for days: it stays
// awake, and follows the link when an admin replaces it or turns it off.
export default function GroupQr() {
  const { groupId } = useParams();
  const [invite, setInvite] = useState(null); // { url, group: { name, photo_url } }
  const [error, setError] = useState("");
  const full = useFullScreen();
  useStayAwake();

  useEffect(() => {
    let open = true;
    const load = async (first) => {
      try {
        const { data } = await api.functions.invoke("getInviteLink", { group_id: groupId });
        if (!open) return;
        setInvite(data);
        setError("");
      } catch (e) {
        if (!open) return;
        if (first && await api.auth.redirectIfSignedOut(e)) return;
        // The code may no longer work, or isn't theirs to show. Anything else, like the
        // internet dropping for a moment, leaves the code on the screen.
        const refused = [403, 404, 409].includes(e?.status);
        if (refused) setInvite(null);
        if (first || refused) setError(e?.message || t("Could not get the invite. Try again."));
      }
    };
    load(true);
    const timer = setInterval(load, CHECK_EVERY);
    return () => { open = false; clearInterval(timer); };
  }, [groupId]);

  if (!invite) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-6 p-6 text-center">
        {error ? (
          <>
            <p role="alert" className="text-lg">{error}</p>
            <Button variant="outline" asChild><Link to={`/groups/${groupId}`}>{t("Back to the group")}</Link></Button>
          </>
        ) : <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />}
      </div>
    );
  }

  const { url, group } = invite;
  return (
    <div className={`min-h-[100dvh] flex flex-col bg-background print:bg-white print:text-black ${full.on ? "cursor-none" : ""}`}>
      {!full.on && (
        <div className="flex items-center gap-2 p-3 print:hidden">
          <Button variant="ghost" className="gap-1.5 me-auto" asChild>
            <Link to={`/groups/${groupId}`}><ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t("Back to the group")}</Link>
          </Button>
          <Button variant="outline" className="gap-1.5" onClick={() => window.print()} aria-label={t("Print")}>
            <Printer className="w-4 h-4" /> <span className="hidden sm:inline">{t("Print")}</span>
          </Button>
          {full.open && (
            <Button className="gap-1.5" onClick={full.open}><Maximize className="w-4 h-4" /> {t("Full screen")}</Button>
          )}
        </div>
      )}

      {/* Sizes follow the screen, so it reads the same on a laptop and on a TV across the room. */}
      <main className="flex-1 flex flex-col landscape:flex-row items-center justify-center gap-[5vmin] p-[5vmin] text-center landscape:text-start">
        <div className="min-w-0 max-w-full landscape:flex-1 landscape:max-w-[50vw] space-y-[2.5vmin]">
          {group.photo_url && <GroupPhoto url={group.photo_url} className="inline-flex w-[16vmin] h-[16vmin] rounded-[3vmin]" />}
          <h1 dir="auto" className="text-[max(1.75rem,7vmin)] landscape:text-start leading-tight font-medium break-words line-clamp-4">
            {t("Join {name} on Shelf", { name: group.name })}
          </h1>
          <p className="text-[max(1.125rem,3.8vmin)] leading-snug">
            {t("Scan this with your phone's camera, then press send in WhatsApp.")}
          </p>
          <p className="text-[max(0.875rem,2.6vmin)] leading-snug text-muted-foreground print:text-black">
            {t("Borrow each other's books, with no app to download. Members see each other's names and books.")}
          </p>
        </div>
        <div className="shrink-0">
          <QrCode value={url} label={t("QR code that opens WhatsApp")}
            className="w-[min(80vw,50dvh)] landscape:w-[min(42vw,68dvh)] aspect-square rounded-[2vmin] border border-border" />
          {/* For anyone whose camera won't read it. */}
          <p dir="ltr" className="mt-[2vmin] flex items-center justify-center gap-[1vmin] text-[max(0.875rem,2.6vmin)] font-medium">
            <LogoMark className="w-[1.4em] h-[1.4em]" /> {url.replace(/^https?:\/\//, "")}
          </p>
        </div>
      </main>
    </div>
  );
}

// open is missing where a page can't fill the screen, like on an iPhone.
function useFullScreen() {
  const [on, setOn] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const changed = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  return { on, open: document.fullscreenEnabled ? () => document.documentElement.requestFullscreen().catch(() => {}) : null };
}

// Browsers let go of the lock when the page is hidden, so it's asked for again on return.
function useStayAwake() {
  useEffect(() => {
    let lock;
    let open = true;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      const got = await navigator.wakeLock?.request("screen").catch(() => null);
      if (open) lock = got;
      else got?.release();
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      open = false;
      document.removeEventListener("visibilitychange", ask);
      lock?.release();
    };
  }, []);
}
