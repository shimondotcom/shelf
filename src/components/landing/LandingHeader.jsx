import { Link } from "react-router-dom";
import Logo from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";
import { signIn } from "@/lib/signIn";
import { t } from "@/i18n";

// The top of the pages for someone new: the homepage, /how and the map of bookcases, which is
// `wide` because the map goes from side to side.
export default function LandingHeader({ wide = false }) {
  const { isAuthenticated } = useAuth();
  return (
    <header className={cn("w-full mx-auto safe-x h-16 shrink-0 flex items-center justify-between gap-4", !wide && "max-w-6xl md:h-20")}>
      <Logo />
      <div className="flex items-center gap-1">
        <LanguageToggle />
        {isAuthenticated ? (
          <Button asChild variant="ghost"><Link to="/dashboard?tab=my-library">{t("My shelf")}</Link></Button>
        ) : (
          <Button variant="ghost" className="-me-2 text-base" onClick={signIn}>{t("Sign in")}</Button>
        )}
      </div>
    </header>
  );
}
