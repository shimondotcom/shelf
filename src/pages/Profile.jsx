import { useState } from "react";
import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import { api } from "@/api/client";
import AssistantRows from "@/components/admin/AssistantRows";
import PlanRow from "@/components/billing/PlanRow";
import { LogoMark } from "@/components/brand/Logo";
import { HeaderDewey } from "@/components/TextDeweyLink";
import DeleteAccount from "@/components/profile/DeleteAccount";
import DepositCardRow from "@/components/profile/DepositCardRow";
import ProfileDetails from "@/components/profile/ProfileDetails";
import PickupPlaceRow from "@/components/profile/PickupPlaceRow";
import ProfileHeader from "@/components/profile/ProfileHeader";
import { SettingRow, SettingsCard } from "@/components/profile/SettingRow";
import WhatsAppRows from "@/components/profile/WhatsAppRows";
import { ShareNearbyRow } from "@/components/ShareNearby";
import ResponsiveSelect from "@/components/ResponsiveSelect";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/AuthContext";
import { isLanguage, lang, LANGUAGES, t } from "@/i18n";

export default function Profile() {
  const { user } = useAuth();

  if (!user) {
    api.auth.redirectToLogin(window.location.href);
    return null;
  }

  const signOut = () => api.auth.logout(window.location.origin);

  return (
    <div className="min-h-screen bg-background">
      <nav className="md:hidden border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <HeaderDewey />
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={signOut}>
            <LogOut className="w-4 h-4" /> {t("Sign out")}
          </Button>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 lg:px-8 py-6">
        <ProfileHeader onSignOut={signOut} />
        <div className="space-y-4">
          <ProfileDetails />
          <SettingsCard>
            <WhatsAppRows />
            <DepositCardRow />
            <PickupPlaceRow />
            <GroupSharingRow />
            <ShareNearbyRow />
            <LanguageRow />
            <AssistantRows />
            <PlanRow />
            <OtherDevicesRow />
          </SettingsCard>
        </div>
        <DeleteAccount />
      </main>
    </div>
  );
}

// One switch for every group: all of my books, or none of them.
function GroupSharingRow() {
  const { user, updateUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const shares = user.share_books_with_groups !== false;

  const change = async (next) => {
    setSaving(true);
    setError("");
    updateUser({ share_books_with_groups: next });
    try {
      await api.auth.updateMe({ share_books_with_groups: next });
    } catch (e) {
      console.error("Could not save group sharing", e);
      updateUser({ share_books_with_groups: !next });
      setError(t("Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingRow
      title={t("Share my books with my groups")}
      note={shares
        ? t("Members can ask to borrow, and you approve every request. Books you're reading stay private.")
        : t("Your books are hidden from every group.")}
      error={error}
    >
      <Switch checked={shares} onCheckedChange={change} disabled={saving} aria-label={t("Share my books with my groups")} />
    </SettingRow>
  );
}

// Saves the choice, then the page reloads in the new language.
function LanguageRow() {
  const { user, chooseLanguage } = useAuth();
  const [switchingTo, setSwitchingTo] = useState(null);
  const current = isLanguage(user.locale) ? user.locale : lang;

  const change = (next) => {
    if (next === lang && next === user.locale) return;
    setSwitchingTo(next);
    chooseLanguage(next);
  };

  return (
    <SettingRow title={t("Language")} note={t("Used on the website and in every email we send you.")}>
      <ResponsiveSelect
        label={t("Language")}
        value={switchingTo || current}
        onValueChange={change}
        options={LANGUAGES.map(({ code, name }) => ({ value: code, label: name }))}
        triggerClassName="w-auto gap-2 text-sm"
      />
    </SettingRow>
  );
}

// For someone who forgot to sign out on a computer that isn't theirs.
function OtherDevicesRow() {
  const [state, setState] = useState("idle"); // idle, working, done
  const [error, setError] = useState("");

  const signOutElsewhere = async () => {
    setState("working");
    setError("");
    try {
      await api.auth.signOutElsewhere();
      setState("done");
    } catch (e) {
      console.error("Could not sign out the other devices", e);
      setError(t("Something went wrong. Please try again."));
      setState("idle");
    }
  };

  return (
    <SettingRow
      title={t("Other devices")}
      note={
        <span role="status">
          {state === "done"
            ? t("Done. You're signed out everywhere except here. A page left open somewhere can stay visible for up to an hour.")
            : t("Forgot to sign out on another computer? This signs you out everywhere except here.")}
        </span>
      }
      error={error}
    >
      <Button variant="outline" size="sm" onClick={signOutElsewhere} disabled={state !== "idle"}>
        {state === "done" ? t("Signed out") : t("Sign out")}
      </Button>
    </SettingRow>
  );
}
