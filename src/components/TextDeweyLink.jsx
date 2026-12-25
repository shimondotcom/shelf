import { Link, useLocation } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { lang, t } from "@/i18n";
import { useAuth } from "@/lib/AuthContext";
import { deweyChatUrl } from "@/lib/dewey";
import { connectUrl, isPhoneOnly, useWhatsAppLink } from "@/lib/whatsappLink";

// The way to Dewey from the signed-in pages. Someone whose number isn't connected goes to
// the connect step first: a plain chat would start a second, empty shelf for that number.
function TextDeweyLink({ children, ...props }) {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const link = useWhatsAppLink();
  const label = t("Text Dewey on WhatsApp");

  if (isPhoneOnly(user) || link?.status === "linked") {
    return <a href={deweyChatUrl(lang)} target="_blank" rel="noopener noreferrer" title={label} aria-label={label} {...props}>{children}</a>;
  }
  // Not known yet, or this copy of Shelf has no Dewey.
  if (!link?.available) return null;
  return <Link to={connectUrl(pathname + search)} title={label} aria-label={label} {...props}>{children}</Link>;
}

// In the side menu. Tablets get only the icon, like the rest of the menu.
export function SidebarDewey() {
  return (
    <TextDeweyLink className="flex items-center justify-center gap-2 mx-2 mb-2 min-h-11 lg:px-3 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
      <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span className="hidden lg:inline">{t("Text Dewey")}</span>
    </TextDeweyLink>
  );
}

// In the phone header of the signed-in pages, where it never covers a book. The narrowest
// phones get only the icon.
export function HeaderDewey() {
  return (
    <TextDeweyLink className="md:hidden ms-auto me-1 inline-flex min-w-0 items-center gap-1.5 h-9 px-2.5 rounded-full bg-primary text-primary-foreground text-xs font-medium whitespace-nowrap">
      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="truncate max-[374px]:hidden">{t("Text Dewey")}</span>
    </TextDeweyLink>
  );
}
