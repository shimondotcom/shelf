import { Link } from "react-router-dom";
import Logo from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { signIn } from "@/lib/signIn";
import { t } from "@/i18n";

// The top of the pages that explain Shelf to someone new: the homepage and /how.
export default function LandingHeader() {
  const { isAuthenticated } = useAuth();
  return (
    <header className="w-full max-w-6xl mx-auto safe-x h-16 md:h-20 shrink-0 flex items-center justify-between gap-4">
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
