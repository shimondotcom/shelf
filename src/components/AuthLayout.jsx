import React from "react";
import LanguageToggle from "@/components/LanguageToggle";
import Logo from "@/components/brand/Logo";
import { rich, t } from "@/i18n";

// Split layout: a calm form column plus (on desktop) a brand panel that reminds
// people what Shelf is for. On phones it collapses to a single, thumb-friendly column.
export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="min-h-[100dvh] bg-background grid lg:grid-cols-2">
      <div className="flex flex-col safe-x py-6 lg:px-16">
        <div className="flex items-center justify-between">
          <Logo />
          <LanguageToggle />
        </div>
        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            {Icon && (
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-accent mb-6">
                <Icon className="w-6 h-6 text-accent-foreground" aria-hidden="true" />
              </div>
            )}
            <h1 className="font-fraunces text-[34px] leading-tight font-semibold tracking-tight text-foreground">{title}</h1>
            {subtitle && <p className="text-muted-foreground mt-2 text-base leading-relaxed">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="text-sm text-muted-foreground mt-8">{footer}</div>}
          </div>
        </div>
        <p className="text-xs text-muted-foreground text-center lg:text-start">
          {rich("By continuing, you confirm that you're 18 or over and agree to the <0>Terms of Service</0> and <1>Privacy Policy</1>.", {},
            [<a href="/terms" className="underline hover:text-foreground" />, <a href="/privacy" className="underline hover:text-foreground" />])}
        </p>
      </div>

      <aside className="hidden lg:flex relative overflow-hidden bg-primary text-primary-foreground p-16 flex-col justify-between">
        <div className="absolute inset-0 paper-grain opacity-30" />
        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-marigold">Shelf</p>
          <p className="mt-6 font-fraunces text-4xl leading-tight font-medium">
            {rich("“Can I borrow that?”<0/><1>“Of course. It's on my Shelf.”</1>", {}, [<br />, <span className="opacity-70" />])}
          </p>
          <ul className="mt-10 space-y-3 text-[15px] opacity-90">
            <li>{t("📚 See every book your friends own")}</li>
            <li>{t("🤝 Lend with a due date, not a sticky note")}</li>
            <li>{t("🔔 Reminders are sent for you")}</li>
          </ul>
        </div>
        <div className="relative" aria-hidden="true">
        <div className="flex items-end gap-1.5 px-2">
          {[
            [110, "bg-marigold"], [140, "bg-primary-foreground"], [96, "bg-clay"], [150, "bg-primary-foreground/60"],
            [120, "bg-marigold/80"], [132, "bg-primary-foreground/90"], [104, "bg-clay/80"], [144, "bg-primary-foreground/70"],
            [116, "bg-marigold"], [128, "bg-primary-foreground"],
          ].map(([h, c], i) => (
            <span key={i} className={`w-8 rounded-t-[3px] ${c}`} style={{ height: h }} />
          ))}
        </div>
        <div className="h-3 rounded-sm bg-[#B98D5E] shadow-[0_6px_0_-2px_#8E6A45]" />
        </div>
      </aside>
    </div>
  );
}
