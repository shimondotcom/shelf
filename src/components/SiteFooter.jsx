import LanguageToggle from "@/components/LanguageToggle";
import Logo from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export function FooterLink(props) {
  return <a className="hover:text-foreground" {...props} />;
}

export function Copyright({ className }) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      {t("© {year} Ageless Industries, LLC", { year: new Date().getFullYear() })}
    </p>
  );
}

// `width` should match the page's content container so the footer lines up with it.
export default function SiteFooter({ width = "max-w-6xl" }) {
  return (
    <footer className="border-t border-border mt-8 safe-bottom">
      <div className={`${width} mx-auto safe-x py-10 flex flex-col md:flex-row items-center md:items-start justify-between gap-6 text-center md:text-start`}>
        <div>
          <Logo markClassName="w-7 h-7" textClassName="text-lg" />
          <p className="mt-2 text-sm text-muted-foreground max-w-xs">
            {t("A lending library for you and your friends.")}
          </p>
        </div>
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <FooterLink href="/how">{t("How it works")}</FooterLink>
          <FooterLink href="/how#faq">{t("FAQ")}</FooterLink>
          <FooterLink href="/assistants">{t("Connect Muse or Claude")}</FooterLink>
          <FooterLink href="/plan">{t("Pricing")}</FooterLink>
          <FooterLink href="/privacy">{t("Privacy")}</FooterLink>
          <FooterLink href="/terms">{t("Terms")}</FooterLink>
          <FooterLink href="https://github.com/shimondotcom/shelf" target="_blank" rel="noopener noreferrer">{t("Open source on GitHub")}</FooterLink>
          <FooterLink href="mailto:hello@shelf.is">{t("Contact")}</FooterLink>
          <LanguageToggle className="h-auto w-auto hover:bg-transparent" />
        </nav>
      </div>
      <div className={`${width} mx-auto safe-x pb-8 text-center md:text-start`}>
        <Copyright />
      </div>
    </footer>
  );
}
