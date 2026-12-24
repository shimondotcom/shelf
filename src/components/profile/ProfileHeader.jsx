import { Camera, ImageOff, Loader2, LogOut, MoreHorizontal, User } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ProfileRatings from "@/components/profile/ProfileRatings";
import { usePhotoPicker } from "@/hooks/usePhotoPicker";
import { useAuth } from "@/lib/AuthContext";
import { shownEmail } from "@/lib/personName";
import { t } from "@/i18n";

// The top of the profile. A new photo saves as soon as it's picked.
export default function ProfileHeader({ onSignOut }) {
  const { user, updateUser } = useAuth();
  const { busy, error, pick, remove, input } = usePhotoPicker(async (file) => {
    updateUser({ avatar_url: await api.auth.savePhoto(file) });
  });
  const label = user.avatar_url ? t("Change photo") : t("Add a photo");
  const name = user.full_name || t("Your Profile");

  return (
    <header className="mb-6">
      {input}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          aria-label={label}
          title={label}
          className="relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-accent flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {user.avatar_url
            ? <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
            : <User className="w-2/5 h-2/5 text-primary" />}
          <span className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-primary text-primary-foreground border-2 border-background flex items-center justify-center">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium break-words"><bdi>{name}</bdi></h1>
          <p className="text-sm text-muted-foreground truncate">{shownEmail(user.email)}</p>
          <ProfileRatings />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Phones have this in the header */}
          <Button variant="outline" size="sm" className="hidden md:inline-flex gap-1.5" onClick={onSignOut}>
            <LogOut className="w-4 h-4" /> {t("Sign out")}
          </Button>
          {user.avatar_url && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" disabled={busy} aria-label={t("Options for {title}", { title: name })}>
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={pick}><Camera className="w-4 h-4 me-2" /> {t("Change photo")}</DropdownMenuItem>
                <DropdownMenuItem onClick={remove}><ImageOff className="w-4 h-4 me-2" /> {t("Remove photo")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </header>
  );
}
