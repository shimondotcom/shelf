import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { api } from "@/api/client";
import { useAuth } from "@/lib/AuthContext";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import Overview from "@/components/admin/Overview";
import People from "@/components/admin/People";
import Lending from "@/components/admin/Lending";
import Dewey from "@/components/admin/Dewey";
import Bookcases from "@/components/admin/Bookcases";
import EmailTemplateEditor from "@/components/admin/EmailTemplateEditor";
import { t } from "@/i18n";

const TABS = [
  { id: "overview", label: t("Overview"), byPeriod: true },
  { id: "people", label: t("People") },
  { id: "lending", label: t("Lending") },
  { id: "dewey", label: "Dewey", byPeriod: true },
  { id: "bookcases", label: t("Bookcases") },
  { id: "emails", label: t("Emails") },
];
const PERIODS = [
  { days: 7, label: t("7 days") },
  { days: 28, label: t("4 weeks") },
  { days: 84, label: t("12 weeks") },
];

const Spinner = () => (
  <div className="flex justify-center py-24">
    <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
  </div>
);

export default function Admin() {
  const { user, isLoadingAuth } = useAuth();
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (!isLoadingAuth && !user) api.auth.redirectToLogin(window.location.href);
  }, [user, isLoadingAuth]);

  if (isLoadingAuth || !user) return <div className="min-h-screen bg-background"><Spinner /></div>;
  if (isAdmin) return <AdminPage />;
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-center">
        <div className="text-4xl mb-3">🔒</div>
        <p className="font-fraunces text-xl mb-2">{t("Admin only")}</p>
        <Link to="/dashboard"><Button variant="outline">{t("Back to Dashboard")}</Button></Link>
      </div>
    </div>
  );
}

function AdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((x) => x.id === params.get("tab")) || TABS[0];
  const [days, setDays] = useRemembered("admin-days", PERIODS[0].days);
  const [all, setAll] = useRemembered("admin", {});
  const [loading, setLoading] = useState(!isRemembered("admin"));
  const [error, setError] = useState("");
  const asked = useRef(0);
  const stats = all[days];

  const load = async () => {
    const ask = ++asked.current;
    setLoading(true);
    setError("");
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { data } = await api.functions.invoke("getAdminStats", { days, zone });
      setAll((before) => ({ ...before, [days]: data }));
    } catch (e) {
      if (ask === asked.current) setError(e.message);
    }
    if (ask === asked.current) setLoading(false);
  };
  useEffect(() => { load(); }, [days]);

  const openTab = (id) => {
    setParams(id === "overview" ? {} : { tab: id });
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="md:hidden border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="px-4 h-14 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <Link to="/dashboard"><Button variant="outline" size="sm">{t("Dashboard")}</Button></Link>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h1 className="font-fraunces text-2xl md:text-3xl font-semibold">{t("Admin")}</h1>
          {tab.id !== "emails" && (
            <Button variant="ghost" size="sm" onClick={load} disabled={loading} className="gap-1.5 text-muted-foreground">
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> {t("Refresh")}
            </Button>
          )}
        </div>

        <div className="flex gap-5 border-b border-border mb-6 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => openTab(id)}
              aria-current={tab.id === id ? "page" : undefined}
              className={cn(
                "h-11 text-sm font-medium whitespace-nowrap border-b-2",
                tab.id === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab.byPeriod && (
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5 mb-6" role="group" aria-label={t("Period")}>
            {PERIODS.map((p) => (
              <button
                key={p.days}
                onClick={() => setDays(p.days)}
                aria-pressed={days === p.days}
                className={cn("px-3 h-9 rounded-md text-sm font-medium", days === p.days ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {tab.id === "emails" ? <EmailTemplateEditor /> : (
          <>
            {error && (
              <div role="alert" className="rounded-xl border border-destructive/40 px-4 py-3 mb-6 text-sm">
                {t("The numbers couldn't be loaded: {error}", { error })}
              </div>
            )}
            {!stats ? !error && <Spinner /> : (
              <>
                {tab.id === "overview" && <Overview stats={stats} openTab={openTab} reload={load} />}
                {tab.id === "people" && <People people={stats.people} waitlist={stats.waitlist} reload={load} />}
                {tab.id === "lending" && <Lending lending={stats.lending} />}
                {tab.id === "bookcases" && <Bookcases reload={load} />}
                {tab.id === "dewey" && <Dewey dewey={stats.dewey} mistakes={stats.mistakes} video={stats.video} />}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
