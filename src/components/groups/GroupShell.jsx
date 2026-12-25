import { Link } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";
import { ArrowLeft } from "lucide-react";
import SiteFooter from "@/components/SiteFooter";
import { useShowsSidebar } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import LanguageToggle from "@/components/LanguageToggle";
import { HeaderDewey } from "@/components/TextDeweyLink";
import { t } from "@/i18n";

// Shared chrome for the group pages so they match the dashboard's look.
export default function GroupShell({ children, backTo = "/dashboard", backLabel = t("Dashboard") }) {
  // The side menu replaces the header on wider screens. Invite links use this page signed out, too.
  const hasSidebar = useShowsSidebar();
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className={cn("border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50", hasSidebar && "md:hidden")}>
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <HeaderDewey />
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {backLabel}
          </Link>
        </div>
      </nav>
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-8 md:pt-6">
        {hasSidebar && backTo !== "/dashboard" && (
          <Link
            to={backTo}
            className="hidden md:inline-flex items-center gap-1.5 mb-4 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {backLabel}
          </Link>
        )}
        {children}
      </main>
      <SiteFooter width="max-w-6xl" />
    </div>
  );
}