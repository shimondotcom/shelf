import { Link } from "react-router-dom";
import { Bell, ShieldCheck, User } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import NotificationsPopover from "@/components/NotificationsPopover";
import { HeaderDewey } from "@/components/TextDeweyLink";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { bellCount, useNavBadges } from "@/lib/navBadges";
import { t } from "@/i18n";

// The top of My shelf, Browse and Lending on phones. Wider screens have the side menu and AppTopBar.
export default function PhoneHeader() {
  const { user } = useAuth();
  const waiting = bellCount(useNavBadges());
  return (
    <nav className="md:hidden shrink-0 border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <LogoMark className="w-7 h-7" />
          <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
        </Link>
        <HeaderDewey />
        <div className="flex items-center gap-2">
          {user?.role === "admin" && (
            <Link to="/admin">
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t("Admin")}</span>
              </Button>
            </Link>
          )}
          <NotificationsPopover align="end">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground relative" aria-label={t("Notifications")}>
              <Bell className="w-4 h-4" />
              {waiting > 0 && (
                <span className="absolute -top-1 -end-1 w-4 h-4 bg-primary text-primary-foreground text-[10px] font-medium rounded-full flex items-center justify-center">
                  {waiting > 9 ? "9+" : waiting}
                </span>
              )}
            </Button>
          </NotificationsPopover>
          <Link to="/profile">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{user?.full_name?.split(" ")[0] || t("Profile")}</span>
            </Button>
          </Link>
        </div>
      </div>
    </nav>
  );
}
