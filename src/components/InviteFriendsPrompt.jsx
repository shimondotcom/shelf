import { Link } from "react-router-dom";
import { X, Users, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export default function InviteFriendsPrompt({ bookCount, onClose }) {
  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4">
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="relative window-box bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-md shadow-xl"
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="absolute top-3 end-3 text-muted-foreground"
        >
          <X className="w-4 h-4" />
        </Button>

        <div className="p-6 sm:p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Users className="w-7 h-7 text-primary" />
          </div>
          <h2 className="font-fraunces text-2xl font-medium mb-2">
            {t("Your shelf is looking great! 📚")}
          </h2>
          <p className="text-muted-foreground text-sm mb-6 max-w-sm mx-auto">
            {t("You've got {bookCount} books ready to share. Invite a few friends so they can browse your collection — and you can borrow from theirs too.", { bookCount })}
          </p>

          <div className="flex flex-col gap-2">
            <Link to="/friends" onClick={onClose}>
              <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
                <Sparkles className="w-4 h-4" /> {t("Invite Friends")}
              </Button>
            </Link>
            <Button variant="ghost" onClick={onClose} className="text-muted-foreground">
              {t("Maybe later")}
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}