import { MessageCircle } from "lucide-react";
import ShelfVideo from "@/components/landing/ShelfVideo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { t } from "@/i18n";

// Someone who scans a sticker may never have heard of Shelf. Members have, so they only get Dewey.
export default function AboutShelf({ intro, dewey, note }) {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return null;
  return (
    <section className="space-y-5 border-t border-border pt-7">
      {!isAuthenticated && (
        <>
          <div className="space-y-1.5">
            <h2 className="text-xl font-medium">{t("What's Shelf?")}</h2>
            <p className="text-muted-foreground">{intro}</p>
          </div>
          <div className="pb-5"><ShelfVideo /></div>
        </>
      )}
      <Button size="lg" variant={isAuthenticated ? "outline" : "default"} className="w-full h-12 gap-2 text-base" asChild>
        <a href={dewey}><MessageCircle className="w-5 h-5" /> {t("Text Dewey on WhatsApp")}</a>
      </Button>
      {!isAuthenticated && <p className="text-sm text-muted-foreground text-center">{note}</p>}
    </section>
  );
}
