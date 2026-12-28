import { Bell } from "lucide-react";
import NotificationsPopover from "@/components/NotificationsPopover";
import { Button } from "@/components/ui/button";
import { bellCount, useNavBadges } from "@/lib/navBadges";
import { t } from "@/i18n";

// Slim bar beside the side menu. Phones have the bell in the dashboard's header.
export default function AppTopBar() {
  const waiting = bellCount(useNavBadges());
  const label = t("Notifications");
  return (
    <div className="hidden md:flex sticky top-0 z-30 h-12 items-center justify-end gap-1 px-4 lg:px-8 border-b border-border bg-background/90 backdrop-blur-sm">
      <NotificationsPopover align="end">
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground"
          title={label}
          aria-label={waiting > 0 ? t("{label} ({count} pending)", { label, count: waiting }) : label}
        >
          <Bell className="w-5 h-5" />
          {waiting > 0 && (
            <span className="absolute top-0 end-0 min-w-[18px] h-[18px] px-1 rounded-full bg-clay text-white text-[10px] font-bold leading-[18px] text-center">
              {waiting > 9 ? "9+" : waiting}
            </span>
          )}
        </Button>
      </NotificationsPopover>
    </div>
  );
}
