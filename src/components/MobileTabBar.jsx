import { Link, useLocation } from "react-router-dom";
import { Library, BookMarked, ArrowLeftRight, Users, UsersRound } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";
import { useNavBadges } from "@/lib/navBadges";
import { t } from "@/i18n";

// Old links (emails, notifications) use these; Dashboard shows them as "lending".
const LEGACY_TABS = { requests: "lending", "lent-books": "lending", "borrowed-books": "lending" };

// Thumb-reachable navigation for signed-in users on phones. Hidden on md+ where
// the page headers already show the same destinations.
const ITEMS = [
  { to: "/dashboard?tab=browse", label: t("Browse"), icon: Library, match: (p, t) => p === "/dashboard" && (!t || t === "browse") },
  { to: "/dashboard?tab=my-library", label: t("My shelf"), icon: BookMarked, match: (p, t) => p === "/dashboard" && t === "my-library" },
  { to: "/dashboard?tab=lending", label: t("Lending"), icon: ArrowLeftRight, badge: "lending", match: (p, t) => p === "/dashboard" && t === "lending" },
  { to: "/friends", label: t("Friends"), icon: Users, match: (p) => p.startsWith("/friends") },
  { to: "/groups", label: t("Groups"), icon: UsersRound, match: (p) => p.startsWith("/groups") },
];

export const TAB_BAR_ROUTES = ["/dashboard", "/friends", "/groups", "/profile"];

export function showsTabBar(pathname) {
  return TAB_BAR_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

export default function MobileTabBar() {
  const { isAuthenticated } = useAuth();
  const badges = useNavBadges();
  const { pathname, search } = useLocation();
  if (!isAuthenticated || !showsTabBar(pathname)) return null;
  const rawTab = new URLSearchParams(search).get("tab");
  const tab = LEGACY_TABS[rawTab] || rawTab;
  return (
    <>
      {/* spacer so page content isn't hidden behind the bar */}
      <div className="md:hidden h-[calc(64px+env(safe-area-inset-bottom))]" aria-hidden="true" />
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md safe-bottom"
        aria-label={t("Main")}
      >
        <ul className="grid grid-cols-5">
          {ITEMS.map(({ to, label, icon: Icon, match, badge }) => {
            const active = match(pathname, tab);
            const count = badge ? badges[badge] : 0;
            return (
              <li key={to}>
                <Link
                  to={to}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 h-[60px] text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-current={active ? "page" : undefined}
                  aria-label={count > 0 ? t("{label} ({count} pending)", { label, count }) : undefined}
                >
                  <span className={cn("relative rounded-full px-3 py-1 transition-colors", active && "bg-accent")}>
                    <Icon className="w-5 h-5" />
                    {count > 0 && (
                      <span className="absolute -top-0.5 end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-clay text-white text-[10px] font-bold leading-[18px] text-center ring-2 ring-card">
                        {count > 9 ? "9+" : count}
                      </span>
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
