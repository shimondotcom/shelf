import { useLocation } from "react-router-dom";
import { Library, BookMarked, ArrowLeftRight, Users, UsersRound } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { onWaitlist } from "@/lib/waitlist";
import { t } from "@/i18n";

// The dashboard's sections, picked with ?tab=. My shelf is the one Shelf opens on. "lending"
// (requests, lent and borrowed books, past loans) is the last tab, which emails and WhatsApp
// alerts link to; old links still use the names in LEGACY_TABS.
const DASHBOARD_TABS = ["my-library", "browse", "lending"];
const LEGACY_TABS = { requests: "lending", "lent-books": "lending", "borrowed-books": "lending" };

export function dashboardTab(search) {
  const tab = new URLSearchParams(search).get("tab");
  return LEGACY_TABS[tab] || (DASHBOARD_TABS.includes(tab) ? tab : "my-library");
}

const isDashboard = (tab) => (path, current) => path === "/dashboard" && current === tab;
const isUnder = (route) => (path) => path === route || path.startsWith(route + "/");

// Main destinations, in the side menu on computers and the tab bar on phones.
export const NAV_ITEMS = [
  { to: "/dashboard?tab=my-library", label: t("My shelf"), icon: BookMarked, match: isDashboard("my-library") },
  // Opens on the map (Shimon, 30 December 2026: "browsing by where people are"); the list of books is its other side.
  { to: "/bookcases", label: t("Browse"), icon: Library, match: (path, tab) => isDashboard("browse")(path, tab) || isUnder("/bookcases")(path) },
  { to: "/friends", label: t("Friends"), icon: Users, match: isUnder("/friends") },
  { to: "/groups", label: t("Groups"), icon: UsersRound, match: isUnder("/groups") },
  { to: "/dashboard?tab=lending", label: t("Lending"), icon: ArrowLeftRight, badge: "lending", match: isDashboard("lending") },
];

// The map of street bookcases is the other half of Browse. Signed out it has no menu, like any public page.
const TAB_BAR_ROUTES = ["/dashboard", "/bookcases", "/friends", "/groups", "/profile"];
const SIDEBAR_ROUTES = [...TAB_BAR_ROUTES, "/admin"];
const NO_MENU = /^\/groups\/[^/]+\/qr\/?$/; // a group's QR code has the whole screen

const useSignedInOn = (routes) => {
  const { isAuthenticated, user } = useAuth();
  const { pathname } = useLocation();
  return isAuthenticated && !onWaitlist(user) && !NO_MENU.test(pathname) && routes.some((r) => isUnder(r)(pathname));
};

export const useShowsTabBar = () => useSignedInOn(TAB_BAR_ROUTES);
export const useShowsSidebar = () => useSignedInOn(SIDEBAR_ROUTES);
