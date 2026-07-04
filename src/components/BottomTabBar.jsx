import { useLocation, useNavigate } from "react-router-dom";
import { Home, Share2, User } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

const TABS = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/friends", label: "Share", icon: Share2 },
  { to: "/profile", label: "Profile", icon: User },
];

export default function BottomTabBar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  // The tab bar is a logged-in, app-like navigation. On the public web experience
  // (landing page, public shelves for logged-out visitors) it points at pages that
  // require an account, so we hide it entirely until the user is signed in.
  if (!isAuthenticated) return null;

  const handleTabClick = (to, active) => {
    if (active) {
      // Re-tapping the active tab resets it to its root (scroll up + clear nested state).
      window.scrollTo({ top: 0, behavior: "smooth" });
      // Navigate to the tab root even if already there, replacing history so we don't stack.
      navigate(to, { replace: true });
    } else {
      navigate(to);
    }
  };

  return (
    <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t border-border safe-bottom">
      <div className="flex items-stretch justify-around">
        {TABS.map(({ to, label, icon: Icon }) => {
          const active = pathname.startsWith(to);
          return (
            <button
              key={to}
              type="button"
              onClick={() => handleTabClick(to, active)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-touch py-2 text-[11px] font-medium transition-colors ${
                active ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : ""}`} />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}