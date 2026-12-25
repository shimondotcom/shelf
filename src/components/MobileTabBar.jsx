import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { lendingBadge, useNavBadges } from "@/lib/navBadges";
import { NAV_ITEMS, dashboardTab, useShowsTabBar } from "@/lib/navigation";
import { t } from "@/i18n";

// Thumb-reachable navigation for signed-in users on phones. Hidden on md+ where
// the side menu (AppSidebar) shows the same destinations.
export default function MobileTabBar() {
  const badges = useNavBadges();
  const { pathname, search } = useLocation();
  const visible = useShowsTabBar();
  if (!visible) return null;
  const tab = dashboardTab(search);
  return (
    <>
      {/* spacer so page content isn't hidden behind the bar */}
      <div className="md:hidden h-[calc(64px+env(safe-area-inset-bottom))]" aria-hidden="true" />
      <nav
        className="phone-tab-bar md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md safe-bottom"
        aria-label={t("Main")}
      >
        <ul className="grid grid-cols-5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, match, badge }) => {
            const active = match(pathname, tab);
            const { count = 0, urgent, dot, label: spoken } = badge === "lending" ? lendingBadge(badges, label) : {};
            return (
              <li key={to}>
                <Link
                  to={to}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 h-[60px] text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-current={active ? "page" : undefined}
                  aria-label={spoken}
                >
                  <span className={cn("relative rounded-full px-3 py-1 transition-colors", active && "bg-accent")}>
                    <Icon className="w-5 h-5" />
                    {count > 0 && (
                      <span className={cn("absolute -top-0.5 end-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold leading-[18px] text-center ring-2 ring-card", urgent ? "bg-clay text-white" : "bg-primary text-primary-foreground")}>
                        {count > 9 ? "9+" : count}
                      </span>
                    )}
                    {dot && <span className="absolute top-0.5 end-2 w-2 h-2 rounded-full bg-clay ring-2 ring-card" aria-hidden="true" />}
                    {/* no friends yet: a nudge to add the first one */}
                    {to === "/friends" && badges.friends === 0 && (
                      <span className="absolute top-0.5 end-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-card" aria-hidden="true" />
                    )}
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
