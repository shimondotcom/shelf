import { Link } from "react-router-dom";
import Logo from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export default function PageNotFound() {
  return (
    <div className="min-h-[100dvh] bg-background flex flex-col safe-x py-6">
      <Logo />
      <div className="flex-1 flex items-center justify-center">
        <div className="max-w-md text-center">
          <div className="flex items-end justify-center gap-1.5 mb-8" aria-hidden="true">
            <span className="w-7 h-24 rounded-t-[3px] bg-primary" />
            <span className="w-6 h-20 rounded-t-[3px] bg-marigold" />
            <span className="w-7 h-24 rounded-t-[3px] border-2 border-dashed border-muted-foreground/40" />
            <span className="w-6 h-28 rounded-t-[3px] bg-clay" />
          </div>
          <h1 className="font-fraunces text-4xl font-semibold">{t("This page is out on loan")}</h1>
          <p className="mt-3 text-muted-foreground">{t("We couldn't find what you were looking for. It may have moved, or the link may be wrong.")}</p>
          <Button asChild className="mt-8 h-11 rounded-full px-6">
            <Link to="/">{t("Back to Shelf")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
