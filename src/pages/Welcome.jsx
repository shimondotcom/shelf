import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/api/client";
import { LogoMark } from "@/components/brand/Logo";
import { t } from "@/i18n";

// Landing target for the "Create your account" button in friend-invite emails.
// It immediately sends the visitor into the login/signup flow, then lands
// them on the Dashboard (where the tour (ShelfTour) auto-runs for first-time users and
// the inviting friend + their lent books already appear via the accepted connection).
export default function Welcome() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoadingAuth) return;
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    } else {
      api.auth.redirectToLogin(`${window.location.origin}/dashboard`);
    }
  }, [isAuthenticated, isLoadingAuth, navigate]);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-4 text-center">
      <LogoMark className="w-12 h-12" />
      <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      <p className="text-muted-foreground text-sm">{t("Setting up your account…")}</p>
    </div>
  );
}