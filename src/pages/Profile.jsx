import { useState, useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Trash2, Save, User, Copy, Check } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/AuthContext";
import BorrowerScore from "@/components/BorrowerScore";
import PastLoans from "@/components/PastLoans";
import PlanCard from "@/components/billing/PlanCard";
import { WhatsAppCard } from "@/components/WhatsAppCard";
import LanguageToggle from "@/components/LanguageToggle";
import { lang, t } from "@/i18n";

export default function Profile() {
  const { user, logout, chooseLanguage } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.full_name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [username, setUsername] = useState(user?.username || "");
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number || "");
  const [phoneType, setPhoneType] = useState(user?.phone_type || "regular");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareWithGroups, setShareWithGroups] = useState(user?.share_books_with_groups !== false);
  const [savingSharing, setSavingSharing] = useState(false);
  const [switchingTo, setSwitchingTo] = useState(null);

  // Auto-assign a username so every user always has a short shareable URL.
  useEffect(() => {
    if (user && !user.username) {
      api.functions.invoke("ensureUsername", {}).then((res) => {
        const assigned = res?.data?.username;
        if (assigned) setUsername(assigned);
      }).catch(() => {});
    }
  }, [user]);

  const shelfUrl = username ? `${window.location.origin}/shelf/${username}` : "";

  const handleCopy = () => {
    if (!shelfUrl) return;
    navigator.clipboard.writeText(shelfUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!user) {
    api.auth.redirectToLogin(window.location.href);
    return null;
  }

  // Group sharing is one switch for every group: all of my books, or none of them.
  const handleGroupSharing = async (next) => {
    setShareWithGroups(next);
    setSavingSharing(true);
    try {
      await api.auth.updateMe({ share_books_with_groups: next });
    } catch {
      setShareWithGroups(!next);
    } finally {
      setSavingSharing(false);
    }
  };

  // Saves the setting, then reloads the page in the new language.
  const handleLanguage = (next) => {
    if (next === lang && next === user.locale) return;
    setSwitchingTo(next);
    chooseLanguage(next);
  };

  const handleSave = async () => {
    setSaving(true);
    await api.auth.updateMe({ full_name: name, bio, username, phone_number: phoneNumber, phone_type: phoneType });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const signOut = () => api.auth.logout(window.location.origin);

  const handleDelete = async () => {
    await api.auth.deleteMe?.();
    logout(true);
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="md:hidden border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            onClick={signOut}
          >
            <LogOut className="w-4 h-4" /> {t("Sign out")}
          </Button>
        </div>
      </nav>

      <div className="max-w-lg lg:max-w-5xl mx-auto px-4 lg:px-8 py-12 md:pt-6 lg:pb-8">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-14 h-14 rounded-full bg-accent flex items-center justify-center">
            {user.avatar_url
              ? <img src={user.avatar_url} alt={t("avatar")} className="w-14 h-14 rounded-full object-cover" />
              : <User className="w-6 h-6 text-primary" />
            }
          </div>
          <div>
            <h1 className="font-fraunces text-2xl font-medium">{user.full_name || t("Your Profile")}</h1>
            <p className="text-sm text-muted-foreground">{user.email}</p>
            <BorrowerScore email={user.email} />
          </div>
          {/* Phones have this in the header */}
          <Button variant="outline" size="sm" className="hidden md:inline-flex ms-auto gap-1.5" onClick={signOut}>
            <LogOut className="w-4 h-4" /> {t("Sign out")}
          </Button>
        </div>

        <div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Display Name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Your name")} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Username")}</Label>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))}
              placeholder="your-username"
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("Customize your username to personalize your public shelf link.")}
            </p>
            {username && (
              <div className="mt-3 flex items-center gap-2 bg-muted/50 border border-border rounded-lg p-2">
                <span className="text-xs text-muted-foreground truncate flex-1">{shelfUrl}</span>
                <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="shrink-0 gap-1.5 text-xs">
                  {copied ? <><Check className="w-3.5 h-3.5" /> {t("Copied")}</> : <><Copy className="w-3.5 h-3.5" /> {t("Copy")}</>}
                </Button>
              </div>
            )}
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Email")}</Label>
            <Input value={user.email} disabled className="opacity-60" />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Phone Number")}</Label>
            <Input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+1 555 123 4567"
            />
            <div className="flex gap-2 mt-2">
              {[
                { value: "regular", label: t("📞 Regular") },
                { value: "whatsapp", label: t("💬 WhatsApp") },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPhoneType(opt.value)}
                  className={`flex-1 py-2 text-xs rounded-lg border transition-colors ${
                    phoneType === opt.value
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background border-border hover:bg-accent"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("Shared with book owners when you request to borrow, so they can reach you.")}
            </p>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">{t("Bio")}</Label>
            <Input value={bio} onChange={(e) => setBio(e.target.value)} placeholder={t("A short bio (optional)")} />
          </div>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? t("Saving…") : saved ? t("Saved!") : t("Save Changes")}
          </Button>
        </div>

        <div className="lg:[&>*:first-child]:mt-0">
        <WhatsAppCard onDisconnected={(phone) => { if (phoneNumber === phone) { setPhoneNumber(""); setPhoneType("regular"); } }} />

        {/* Language of the site and of emails */}
        <div className="mt-8 bg-card border border-border rounded-2xl p-6">
          <h2 id="language-heading" className="font-fraunces text-lg font-medium mb-1">{t("Language")}</h2>
          <p className="text-sm text-muted-foreground">{t("Used on the website and in every email we send you.")}</p>
          <div role="radiogroup" aria-labelledby="language-heading" className="flex gap-2 mt-4">
            {[{ value: "en", label: "English" }, { value: "he", label: "עברית" }].map((opt) => {
              const selected = (switchingTo || user.locale || lang) === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  lang={opt.value}
                  disabled={!!switchingTo}
                  onClick={() => handleLanguage(opt.value)}
                  className={`flex-1 h-11 text-sm rounded-lg border transition-colors ${
                    selected
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background border-border hover:bg-accent"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Group sharing */}
        <div className="mt-8 bg-card border border-border rounded-2xl p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-fraunces text-lg font-medium mb-1">{t("Share my books with my groups")}</h2>
              <p className="text-sm text-muted-foreground">
                {t("On by default. Everything on your shelf is visible to the lending groups you belong to, so members can request it without adding you as a friend. Books you're currently reading stay private, and you still approve every request.")}
              </p>
            </div>
            <Switch
              checked={shareWithGroups}
              onCheckedChange={handleGroupSharing}
              disabled={savingSharing}
              aria-label={t("Share my books with my groups")}
              className="shrink-0 mt-1"
            />
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            {shareWithGroups
              ? t("Your books appear in your groups automatically — nothing to pick book by book.")
              : t("Your books are hidden from every group. Turn this back on to share your whole shelf again.")}
          </p>
        </div>

        <PlanCard />

        {/* Lending history */}
        <div className="mt-8">
          <h2 className="font-fraunces text-lg font-medium mb-3">{t("Past loans")}</h2>
          <PastLoans />
        </div>

        {/* Danger zone */}
        <div className="mt-8 bg-card border border-destructive/30 rounded-2xl p-6">
          <h2 className="font-fraunces text-lg font-medium text-destructive mb-2">{t("Danger Zone")}</h2>
          <p className="text-sm text-muted-foreground mb-4">
            {t("Permanently delete your account. This cannot be undone.")}
          </p>
          {!confirmDelete ? (
            <Button
              variant="outline"
              className="border-destructive/50 text-destructive hover:bg-destructive/10 gap-2"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="w-4 h-4" /> {t("Delete Account")}
            </Button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-destructive">{t("Are you sure? This will remove your account and library.")}</p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setConfirmDelete(false)} className="flex-1">{t("Cancel")}</Button>
                <Button
                  onClick={handleDelete}
                  className="flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {t("Yes, delete")}
                </Button>
              </div>
            </div>
          )}
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}