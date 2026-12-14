import { Link } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";
import { ArrowLeft } from "lucide-react";
import SiteFooter from "@/components/SiteFooter";

// Shared chrome for the group pages so they match the dashboard's look.
export default function GroupShell({ children, backTo = "/dashboard", backLabel = "Dashboard" }) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {backLabel}
          </Link>
        </div>
      </nav>
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-8">{children}</main>
      <SiteFooter width="max-w-5xl" />
    </div>
  );
}