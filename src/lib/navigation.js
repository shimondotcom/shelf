import { useLocation } from "react-router-dom";
import { Library, BookMarked, Users, UsersRound } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { t } from "@/i18n";

// The dashboard's sections, picked with ?tab=. My shelf is the one Shelf opens on. "lending"
// (requests, lent and borrowed books, past loans) is a page inside My shelf that emails and
// WhatsApp alerts link to; old links still use the names in LEGACY_TABS.
const DASHBOARD_TABS = ["my-library", "browse", "lending"];
const LEGACY_TABS = { requests: "lending", "lent-books": "lending", "borrowed-books": "lending" };

export function dashboardTab(search) {
  const tab = new URLSearchParams(search).get("tab");
  return LEGACY_TABS[tab] || (DASHBOARD_TABS.includes(tab) ? tab : "my-library");
}

const isDashboard = (...tabs) => (path, current) => path === "/dashboard" && tabs.includes(current);
const isUnder = (route) => (path) => path === route || path.startsWith(route + "/");

// Main destinations, in the side menu on computers and the tab bar on phones.
export const NAV_ITEMS = [
  { to: "/dashboard?tab=my-library", label: t("My shelf"), icon: BookMarked, badge: "lending", match: isDashboard("my-library", "lending") },
  { to: "/dashboard?tab=browse", label: t("Browse"), icon: Library, match: isDashboard("browse") },
  { to: "/friends", label: t("Friends"), icon: Users, match: isUnder("/friends") },
  { to: "/groups", label: t("Groups"), icon: UsersRound, match: isUnder("/groups") },
];

const TAB_BAR_ROUTES = ["/dashboard", "/friends", "/groups", "/profile"];
const SIDEBAR_ROUTES = [...TAB_BAR_ROUTES, "/admin"];

const useSignedInOn = (routes) => {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  return isAuthenticated && routes.some((r) => isUnder(r)(pathname));
};

export const useShowsTabBar = () => useSignedInOn(TAB_BAR_ROUTES);
export const useShowsSidebar = () => useSignedInOn(SIDEBAR_ROUTES);
