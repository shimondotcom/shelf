import { Link, useLocation } from "react-router-dom";
import { Library, BookMarked, ArrowLeftRight, Users, UsersRound } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

// Thumb-reachable navigation for signed-in users on phones. Hidden on md+ where
// the page headers already show the same destinations.
const ITEMS = [
  { to: "/dashboard?tab=browse", label: "Browse", icon: Library, match: (p, t) => p === "/dashboard" && (!t || t === "browse") },
  { to: "/dashboard?tab=my-library", label: "My shelf", icon: BookMarked, match: (p, t) => p === "/dashboard" && t === "my-library" },
  { to: "/dashboard?tab=lending", label: "Lending", icon: ArrowLeftRight, match: (p, t) => p === "/dashboard" && t === "lending" },
  { to: "/friends", label: "Friends", icon: Users, match: (p) => p.startsWith("/friends") },
  { to: "/groups", label: "Groups", icon: UsersRound, match: (p) => p.startsWith("/groups") },
];

export const TAB_BAR_ROUTES = ["/dashboard", "/friends", "/groups", "/profile"];

export function showsTabBar(pathname) {
  return TAB_BAR_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

export default function MobileTabBar() {
  const { isAuthenticated } = useAuth();
  const { pathname, search } = useLocation();
  if (!isAuthenticated || !showsTabBar(pathname)) return null;
  const tab = new URLSearchParams(search).get("tab");
  return (
    <>
      {/* spacer so page content isn't hidden behind the bar */}
      <div className="h-[72px] md:hidden safe-bottom" aria-hidden="true" />
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md safe-bottom"
        aria-label="Main"
      >
        <ul className="grid grid-cols-5">
          {ITEMS.map(({ to, label, icon: Icon, match }) => {
            const active = match(pathname, tab);
            return (
              <li key={to}>
                <Link
                  to={to}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 h-[60px] text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <span className={cn("rounded-full px-3 py-1 transition-colors", active && "bg-accent")}>
                    <Icon className="w-5 h-5" />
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
