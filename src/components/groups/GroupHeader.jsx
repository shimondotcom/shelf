import { useState } from "react";
import { Camera, ImageOff, Loader2, MoreHorizontal, UserPlus } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import GroupInvitePanel from "@/components/groups/GroupInvitePanel";
import GroupPhoto from "@/components/groups/GroupPhoto";
import { usePhotoPicker } from "@/hooks/usePhotoPicker";
import { t } from "@/i18n";

const PHOTO = "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl";

// The top of a group's page. Admins can change the photo, which saves as soon as they
// pick one. Members get the invite button too, unless an admin turned that off.
export default function GroupHeader({ group, isAdmin, onChanged }) {
  const [inviting, setInviting] = useState(false);
  const { busy, error, pick, remove, input } = usePhotoPicker(async (file) => {
    await api.groups.savePhoto(group.id, file);
    await onChanged();
  });
  const canInvite = isAdmin || (group.join_link_active && group.members_share);
  const label = group.photo_url ? t("Change photo") : t("Add a photo");

  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-4">
        {isAdmin ? (
          <button
            type="button"
            onClick={pick}
            disabled={busy}
            aria-label={label}
            title={label}
            className="relative shrink-0 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <GroupPhoto url={group.photo_url} className={PHOTO} />
            <span className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-primary text-primary-foreground border-2 border-background flex items-center justify-center">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
            </span>
          </button>
        ) : (
          <GroupPhoto url={group.photo_url} className={PHOTO} />
        )}

        <div className="min-w-0 flex-1">
          <h1 className="font-fraunces text-2xl sm:text-3xl font-medium break-words">{group.name}</h1>
          {group.description && <p className="text-muted-foreground text-sm max-w-2xl mt-1">{group.description}</p>}
          {group.city && (group.city_open || isAdmin) && (
            <p className="text-muted-foreground text-sm max-w-2xl mt-1">
              {group.city_open
                ? t("Public group: anyone around {city} can find it and join.", { city: group.city })
                : t("This group becomes public in the next 3 days. Then anyone around {city} can find it, join it and see the members' names and books.", { city: group.city })}
            </p>
          )}
        </div>

        {canInvite && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button className="gap-1.5 flex-1 sm:flex-none" onClick={() => setInviting(true)}>
              <UserPlus className="w-4 h-4" /> {t("Invite people")}
            </Button>
            {isAdmin && group.photo_url && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" disabled={busy} aria-label={t("Options for {title}", { title: group.name })}>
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
        )}
      </div>
      {input}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}

      <Dialog open={inviting} onOpenChange={setInviting}>
        {/* Without this the email box takes the focus, which opens the keyboard on phones */}
        <DialogContent
          className="sm:max-w-md max-h-[90vh] overflow-y-auto"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="font-fraunces">{t("Invite people")}</DialogTitle>
          </DialogHeader>
          <GroupInvitePanel group={group} isAdmin={isAdmin} onChanged={onChanged} />
        </DialogContent>
      </Dialog>
    </header>
  );
}
