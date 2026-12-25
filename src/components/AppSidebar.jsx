import { Link, useLocation } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { SidebarDewey } from "@/components/TextDeweyLink";
import { useAuth } from "@/lib/AuthContext";
import { lendingBadge, useNavBadges } from "@/lib/navBadges";
import { NAV_ITEMS, dashboardTab } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

// One row of the menu. Tablets get a narrow strip with only the icons.
function Item({ to, label, icon: Icon, active, count = 0, urgent, dot, spoken = label }) {
  return (
    <Link
      to={to}
      title={label}
      aria-label={spoken}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center justify-center lg:justify-start gap-3 w-full h-11 lg:px-3 rounded-xl border text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-border bg-accent text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary",
      )}
    >
      <Icon className={cn("w-5 h-5 shrink-0", active && "text-primary")} />
      <span className="hidden lg:inline truncate">{label}</span>
      {count > 0 && (
        <span className={cn("absolute top-1 end-1 lg:static lg:ms-auto min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold leading-[18px] text-center", urgent ? "bg-clay text-white" : "bg-primary text-primary-foreground")}>
          {count > 9 ? "9+" : count}
        </span>
      )}
      {dot && <span className="absolute top-1.5 end-1.5 lg:static lg:ms-auto w-2 h-2 rounded-full bg-clay" />}
    </Link>
  );
}

export default function AppSidebar() {
  const { user } = useAuth();
  const badges = useNavBadges();
  const { pathname, search } = useLocation();
  const tab = dashboardTab(search);
  const name = user?.full_name || t("Profile");

  return (
    <aside className="hidden md:flex flex-col fixed inset-y-0 start-0 z-40 w-16 lg:w-60 border-e border-border bg-card">
      <Link to="/dashboard" aria-label="Shelf" className="flex items-center justify-center lg:justify-start gap-2.5 h-16 lg:px-5 shrink-0">
        <LogoMark className="w-8 h-8" />
        <span className="hidden lg:inline font-fraunces text-xl font-semibold">Shelf</span>
      </Link>

      <nav aria-label={t("Main")} className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1">
        {NAV_ITEMS.map(({ to, label, icon, match, badge }) => {
          const lending = badge === "lending" ? lendingBadge(badges, label) : {};
          return (
          <Item
            key={to}
            to={to}
            label={label}
            icon={icon}
            active={match(pathname, tab)}
            count={lending.count}
            urgent={lending.urgent}
            spoken={lending.label}
            dot={lending.dot || (to === "/friends" && badges.friends === 0)}
          />
          );
        })}
        {user?.role === "admin" && (
          <div className="pt-3 !mt-3 border-t border-border">
            <Item to="/admin" label={t("Admin")} icon={ShieldCheck} active={pathname === "/admin"} />
          </div>
        )}
      </nav>

      <SidebarDewey />

      <div className="shrink-0 border-t border-border p-2">
        <Link
          to="/profile"
          title={name}
          aria-current={pathname === "/profile" ? "page" : undefined}
          className={cn(
            "flex items-center justify-center lg:justify-start gap-3 lg:px-2 py-2 rounded-xl transition-colors hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            pathname === "/profile" && "bg-accent",
          )}
        >
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
          ) : (
            <span className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-semibold shrink-0">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="hidden lg:block min-w-0">
            <span className="block text-sm font-medium truncate"><bdi>{name}</bdi></span>
            <span className="block text-xs text-muted-foreground">{t("Profile & settings")}</span>
          </span>
        </Link>
      </div>
    </aside>
  );
}
