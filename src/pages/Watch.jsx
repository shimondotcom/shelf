import { useEffect } from "react";
import { MessageCircle } from "lucide-react";
import { api } from "@/api/client";
import LandingHeader from "@/components/landing/LandingHeader";
import ShelfVideo from "@/components/landing/ShelfVideo";
import { Button } from "@/components/ui/button";
import { DEWEY_URL } from "@/lib/dewey";
import { t } from "@/i18n";

// /watch/<language>: the video Dewey links to in his first message. Nobody has to sign in.
// How many times it's opened is counted, once per visit, and nothing about who did.
export default function Watch() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("shelf_watched")) return;
      sessionStorage.setItem("shelf_watched", "1");
    } catch { /* storage blocked: count it anyway */ }
    api.functions.invoke("countVideo").catch(console.error);
  }, []);

  return (
    <div className="min-h-[100svh] bg-background flex flex-col">
      <LandingHeader />
      <main className="flex-1 safe-x py-6 flex flex-col items-center justify-center text-center">
        <h1 className="mb-6 font-fraunces text-3xl sm:text-5xl font-semibold tracking-[-0.02em] text-balance">{t("How Shelf works")}</h1>
        <ShelfVideo withSound />
        <Button size="lg" className="mt-8 h-14 max-w-full rounded-full px-7 text-base gap-2" asChild>
          <a href={DEWEY_URL.split("?")[0]}><MessageCircle className="w-4 h-4" /> {t("Back to Dewey on WhatsApp")}</a>
        </Button>
      </main>
    </div>
  );
}
