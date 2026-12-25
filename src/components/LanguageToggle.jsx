import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { lang, LANGUAGES, t } from "@/i18n";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

// The 🌐 menu that changes the site's language. Each language is listed under its own
// name, so it's readable to the person who needs it. Signed-in people have this setting in
// their profile instead.
export default function LanguageToggle({ className }) {
  const { chooseLanguage, isAuthenticated } = useAuth();
  if (isAuthenticated) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t("Language")}: ${LANGUAGES.find((l) => l.code === lang).name}`}
        className={cn(
          "inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-md text-lg leading-none hover:bg-secondary transition-colors",
          className,
        )}
      >
        <span aria-hidden="true">🌐</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={lang} onValueChange={(next) => next !== lang && chooseLanguage(next)}>
          {LANGUAGES.map(({ code, name }) => (
            <DropdownMenuRadioItem key={code} value={code} lang={code} className="min-h-9">
              <bdi>{name}</bdi>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
