import { useState } from "react";
import { Link } from "react-router-dom";
import DeweyShelf from "@/components/landing/DeweyShelf";
import LandingHeader from "@/components/landing/LandingHeader";
import { SignInToo, TextDeweyButton } from "@/components/landing/TextDewey";
import { Copyright, FooterLink } from "@/components/SiteFooter";
import { signIn } from "@/lib/signIn";
import { rich, t } from "@/i18n";

const SECOND_LINK = "min-touch inline-flex items-center px-2 text-foreground underline underline-offset-4 decoration-foreground/30 hover:decoration-foreground";

// One screen: what Shelf is and one thing to do. Anything that needs explaining goes on /how.
export default function Home() {
  const [texted, setTexted] = useState(false);
  return (
    <div className="min-h-[100svh] bg-background flex flex-col">
      <LandingHeader />

      <main className="flex-1 safe-x py-6 flex flex-col items-center justify-center text-center">
        <DeweyShelf />
        <h1 className="mt-8 max-w-4xl font-fraunces text-[38px] min-[380px]:text-[42px] leading-[1.08] sm:text-6xl font-semibold tracking-[-0.02em] text-balance">
          {rich("Your friends' books, <0>one tap away.</0>", {}, [<span className="text-primary" />])}
        </h1>
        <p className="mt-4 max-w-lg text-lg md:text-xl text-muted-foreground leading-relaxed text-balance">
          {t("Lend and borrow with friends by texting Dewey, our librarian. No app to download.")}
        </p>
        <TextDeweyButton className="mt-7 h-14 max-w-full px-6 min-[380px]:px-8 text-base min-[380px]:text-lg" onClick={() => setTexted(true)} />
        {texted && <SignInToo className="mt-5" />}
        <div className="mt-3 flex flex-wrap justify-center gap-x-3">
          <Link to="/how" className={SECOND_LINK}>{t("How it works")}</Link>
          {!texted && <button onClick={signIn} className={SECOND_LINK}>{t("Sign up on the web")}</button>}
        </div>
      </main>

      <footer className="safe-x safe-bottom shrink-0 text-center text-sm text-muted-foreground">
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          <FooterLink href="/plan">{t("Pricing")}</FooterLink>
          <FooterLink href="/privacy">{t("Privacy")}</FooterLink>
          <FooterLink href="/terms">{t("Terms")}</FooterLink>
        </nav>
        <Copyright className="py-3" />
      </footer>
    </div>
  );
}
