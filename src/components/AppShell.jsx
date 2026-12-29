import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import AppSidebar from "@/components/AppSidebar";
import AppTopBar from "@/components/AppTopBar";
import MobileTabBar from "@/components/MobileTabBar";
import { useAuth } from "@/lib/AuthContext";
import { useOnReturn } from "@/hooks/useOnReturn";
import { loadNavBadges } from "@/lib/navBadges";
import { useShowsSidebar } from "@/lib/navigation";
import { loadWhatsAppLink } from "@/lib/whatsappLink";
import { cn } from "@/lib/utils";

// Navigation around the signed-in pages: a side menu and slim top bar from
// tablet width up, a tab bar on phones. Public pages render as they are.
export default function AppShell({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const showsSidebar = useShowsSidebar();
  // Opening one bookcase after another stays on the same page.
  const page = pathname.replace(/^(\/bookcases)\/.*/, "$1");

  useEffect(() => {
    if (showsSidebar && user?.email) loadNavBadges(user);
  }, [showsSidebar, user?.email, user?.shelf_partner, page]);

  useEffect(() => {
    if (showsSidebar && user?.email) loadWhatsAppLink();
  }, [showsSidebar, user?.email]);

  useOnReturn(() => {
    if (!showsSidebar || !user?.email) return;
    loadNavBadges(user);
    loadWhatsAppLink();
  });

  return (
    <>
      {showsSidebar && <AppSidebar />}
      <div className={cn(showsSidebar && "md:ps-16 lg:ps-60")}>
        {showsSidebar && <AppTopBar />}
        {children}
      </div>
      <MobileTabBar />
    </>
  );
}
