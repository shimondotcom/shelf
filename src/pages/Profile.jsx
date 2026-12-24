import { useState } from "react";
import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import { api } from "@/api/client";
import PlanRow from "@/components/billing/PlanRow";
import { LogoMark } from "@/components/brand/Logo";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import LanguageToggle from "@/components/LanguageToggle";
import ProfileDetails from "@/components/profile/ProfileDetails";
import ProfileHeader from "@/components/profile/ProfileHeader";
import { SettingRow, SettingsCard } from "@/components/profile/SettingRow";
import WhatsAppRows from "@/components/profile/WhatsAppRows";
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
          <LanguageToggle className="ms-auto" />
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
            <GroupSharingRow />
            <LanguageRow />
            <PlanRow />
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

function DeleteAccount() {
  const { logout } = useAuth();
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleDelete = async () => {
    const ok = await confirm({
      title: t("Delete your account?"),
      description: t("Your account and library will be deleted for good. This cannot be undone."),
      confirmText: t("Yes, delete"),
    });
    if (!ok) return;
    setDeleting(true);
    setError("");
    try {
      await api.auth.deleteMe();
      logout(true);
    } catch (e) {
      setError(e.message);
      setDeleting(false);
    }
  };

  return (
    <div className="mt-4 px-5">
      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="py-2 text-xs text-muted-foreground hover:text-destructive hover:underline underline-offset-4 disabled:opacity-60"
      >
        {t("Delete Account")}
      </button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
