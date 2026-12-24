import { Bell } from "lucide-react";
import LanguageToggle from "@/components/LanguageToggle";
import NotificationsPopover from "@/components/NotificationsPopover";
import { Button } from "@/components/ui/button";
import { useNavBadges } from "@/lib/navBadges";
import { t } from "@/i18n";

// Slim bar beside the side menu. Phones have these in each page's own header.
export default function AppTopBar() {
  const { unread } = useNavBadges();
  const label = t("Notifications");
  return (
    <div className="hidden md:flex sticky top-0 z-30 h-12 items-center justify-end gap-1 px-4 lg:px-8 border-b border-border bg-background/90 backdrop-blur-sm">
      <LanguageToggle />
      <NotificationsPopover align="end">
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground"
          title={label}
          aria-label={unread > 0 ? t("{label} ({count} pending)", { label, count: unread }) : label}
        >
          <Bell className="w-5 h-5" />
          {unread > 0 && (
            <span className="absolute top-0 end-0 min-w-[18px] h-[18px] px-1 rounded-full bg-clay text-white text-[10px] font-bold leading-[18px] text-center">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </NotificationsPopover>
    </div>
  );
}
