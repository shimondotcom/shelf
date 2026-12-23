import { Languages } from "lucide-react";
import { lang } from "@/i18n";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

// Switches between English and Hebrew. The label is the language you'd switch to,
// written in that language, so it's readable to the person who needs it.
export default function LanguageToggle({ className }) {
  const { chooseLanguage } = useAuth();
  const next = lang === "he" ? "en" : "he";
  return (
    <button
      type="button"
      lang={next}
      aria-label={next === "he" ? "החלפה לעברית" : "Switch to English"}
      onClick={() => chooseLanguage(next)}
      className={cn(
        "inline-flex items-center gap-1.5 h-9 px-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors whitespace-nowrap",
        className,
      )}
    >
      <Languages className="w-4 h-4" aria-hidden="true" />
      {next === "he" ? "עברית" : "English"}
    </button>
  );
}
