import { ChevronDown, User, Loader2, Check } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DrawerClose,
} from "@/components/ui/drawer";
import { t } from "@/i18n";
import { personName, shownEmail } from "@/lib/personName";

const friendName = (friend) => personName(friend.name, friend.email, t("Friend from WhatsApp"));

/**
 * Friend selector. Standard dropdown on desktop, vaul bottom drawer on mobile.
 *
 * Props: friends [{name, email}], selectedEmail, onSelect(friend), loading
 */
export default function FriendPicker({ friends, selectedEmail, onSelect, loading }) {
  const isMobile = useIsMobile();
  const current = friends.find((f) => f.email === selectedEmail);
  const triggerLabel = current ? friendName(current) : t("Choose a friend...");

  const FriendRow = ({ friend }) => (
    <>
      <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-sm font-medium truncate">{friendName(friend).split("@")[0]}</span>
        {shownEmail(friend.email) && <span className="text-xs text-muted-foreground truncate">{friend.email}</span>}
      </div>
    </>
  );

  if (!isMobile) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-full justify-between text-sm font-normal" disabled={loading}>
            {triggerLabel}
            <ChevronDown className="w-4 h-4 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-full max-h-60 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-2">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            </div>
          ) : (
            friends.map((friend, idx) => (
              <DropdownMenuItem key={idx} onClick={() => onSelect(friend)} className="flex items-center gap-2 cursor-pointer">
                <FriendRow friend={friend} />
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="outline" className="w-full justify-between text-sm font-normal min-touch" disabled={loading}>
          {triggerLabel}
          <ChevronDown className="w-4 h-4 opacity-50" />
        </Button>
      </DrawerTrigger>
      <DrawerContent className="safe-bottom">
        <DrawerHeader>
          <DrawerTitle>{t("Select a friend")}</DrawerTitle>
        </DrawerHeader>
        <div className="px-2 pb-2 max-h-[60dvh] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            friends.map((friend, idx) => (
              <DrawerClose asChild key={idx}>
                <button
                  onClick={() => onSelect(friend)}
                  className="w-full flex items-center gap-2 px-4 py-3 min-touch rounded-lg text-start hover:bg-accent"
                >
                  <FriendRow friend={friend} />
                  {friend.email === selectedEmail && <Check className="w-4 h-4 text-primary shrink-0" />}
                </button>
              </DrawerClose>
            ))
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}