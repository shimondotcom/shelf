import LanguageToggle from "@/components/LanguageToggle";
import Logo from "@/components/brand/Logo";
import { t } from "@/i18n";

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
          <a href="/#how" className="hover:text-foreground">{t("How it works")}</a>
          <a href="/#faq" className="hover:text-foreground">{t("FAQ")}</a>
          <a href="/plan" className="hover:text-foreground">{t("Pricing")}</a>
          <a href="/privacy" className="hover:text-foreground">{t("Privacy")}</a>
          <a href="/terms" className="hover:text-foreground">{t("Terms")}</a>
          <a href="https://github.com/shimondotcom/shelf" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">{t("Open source on GitHub")}</a>
          <a href="mailto:hello@shelf.is" className="hover:text-foreground">{t("Contact")}</a>
          <LanguageToggle className="h-auto w-auto hover:bg-transparent" />
        </nav>
      </div>
      <div className={`${width} mx-auto safe-x pb-8 text-center md:text-start`}>
        <p className="text-xs text-muted-foreground">
          {t("© {year} Ageless Industries, LLC", { year: new Date().getFullYear() })}
        </p>
      </div>
    </footer>
  );
}
