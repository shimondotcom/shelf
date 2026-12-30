import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import NotificationFeed from "@/components/NotificationFeed";
import { useAuth } from "@/lib/AuthContext";
import { t } from "@/i18n";

// `children` is the button that opens it.
export default function NotificationsPopover({ children, ...position }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  // Following one of its links closes it.
  const { key } = useLocation();
  useEffect(() => setOpen(false), [key]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent {...position} className="w-80 sm:w-96 max-h-[70dvh] overflow-y-auto p-0">
        <div className="p-4 border-b border-border">
          <h3 className="font-fraunces text-base font-medium">{t("Notifications")}</h3>
          <p className="text-xs text-muted-foreground">{t("Your borrowing and lending activity.")}</p>
        </div>
        <div className="p-3">
          <NotificationFeed userEmail={user?.email} />
        </div>
      </PopoverContent>
    </Popover>
  );
}
