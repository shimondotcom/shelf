import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/AuthContext";
import { useWhatsAppLink } from "@/lib/whatsappLink";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

const FIELD = "text-xs text-muted-foreground mb-1.5 block";

// Name, shelf link and phone number. The save button shows once something has changed.
export default function ProfileDetails() {
  const { user, updateUser } = useAuth();
  const link = useWhatsAppLink();
  const [edits, setEdits] = useState({});
  const [status, setStatus] = useState("idle"); // idle | saving | saved
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Everyone has a username, so everyone has a short link to share.
  useEffect(() => {
    if (user.username) return;
    api.functions.invoke("ensureUsername", {})
      .then((res) => { if (res?.data?.username) updateUser({ username: res.data.username }); })
      .catch(() => {});
  }, [user.username]);

  const saved = {
    full_name: user.full_name || "",
    username: user.username || "",
    phone_number: user.phone_number || "",
    phone_type: user.phone_type || "regular",
    bio: user.bio || "",
  };
  const form = { ...saved, ...edits };
  const changed = Object.keys(edits).some((key) => edits[key] !== saved[key]);
  const set = (key, value) => {
    setEdits((e) => ({ ...e, [key]: value }));
    setStatus("idle");
    setError("");
  };

  // A connected WhatsApp number already is the contact number, and has its own row in the
  // settings. Until the connection is known, a WhatsApp number is taken to be that one.
  const numberIsConnected = !!saved.phone_number
    && (link ? link.phone === saved.phone_number : saved.phone_type === "whatsapp");

  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/shelf/${saved.username}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const save = async (e) => {
    e.preventDefault();
    setStatus("saving");
    setError("");
    try {
      await api.auth.updateMe(edits);
      updateUser(edits);
      setEdits({});
      setStatus("saved");
      setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 2000);
    } catch (err) {
      console.error("Could not save the profile", err);
      // 23505: the database already has that username
      setError(err.data?.code === "23505"
        ? t("Someone already has that shelf link. Try another one.")
        : t("Something went wrong. Please try again."));
      setStatus("idle");
    }
  };

  return (
    <form onSubmit={save} className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2", !numberIsConnected && "lg:grid-cols-3")}>
        <div>
          <Label htmlFor="profile-name" className={FIELD}>{t("Display Name")}</Label>
          <Input id="profile-name" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} placeholder={t("Your name")} />
        </div>

        <div>
          <Label htmlFor="profile-username" className={FIELD}>{t("Your shelf link")}</Label>
          <div dir="ltr" className="flex items-center h-11 md:h-9 rounded-md border border-input shadow-sm ps-3 pe-0.5 focus-within:ring-1 focus-within:ring-ring">
            <span className="shrink-0 text-base md:text-sm text-muted-foreground">{window.location.host}/shelf/</span>
            <input
              id="profile-username"
              value={form.username}
              onChange={(e) => set("username", e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))}
              required
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 h-full bg-transparent text-base md:text-sm focus:outline-none"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 h-8 w-8 text-muted-foreground"
              onClick={copy}
              disabled={!saved.username || form.username !== saved.username}
              title={copied ? t("Copied") : t("Copy")}
              aria-label={copied ? t("Copied") : t("Copy")}
            >
              {copied ? <Check className="w-4 h-4 text-primary" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
        </div>

        {!numberIsConnected && (
          <div>
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <Label htmlFor="profile-phone" className="text-xs text-muted-foreground">{t("Phone Number")}</Label>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <Checkbox
                  className="rounded"
                  checked={form.phone_type === "whatsapp"}
                  onCheckedChange={(on) => set("phone_type", on ? "whatsapp" : "regular")}
                />
                {t("It's on WhatsApp")}
              </label>
            </div>
            <Input
              id="profile-phone"
              type="tel"
              value={form.phone_number}
              onChange={(e) => set("phone_number", e.target.value)}
              placeholder="+1 555 123 4567"
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              {t("Shared with book owners when you request to borrow, so they can reach you.")}
            </p>
          </div>
        )}

        {/* Not shown anywhere on the site, so only people who wrote one can still change it */}
        {saved.bio && (
          <div>
            <Label htmlFor="profile-bio" className={FIELD}>{t("Bio")}</Label>
            <Input id="profile-bio" value={form.bio} onChange={(e) => set("bio", e.target.value)} />
          </div>
        )}

      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {(changed || status !== "idle") && (
        <Button type="submit" disabled={status !== "idle"} className="w-full sm:w-auto">
          {status === "saving" ? t("Saving…") : status === "saved" ? t("Saved!") : t("Save Changes")}
        </Button>
      )}
    </form>
  );
}
