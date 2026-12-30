// /tlv: what the QR code on the posters around Tel Aviv opens, so this address can never change.
// Whoever scans it has never heard of Shelf: what it is, one button, the video (Shimon), and the two things people
// worry about when they lend a book. Promise only what Shelf does.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { LogoMark } from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import ShelfVideo from "@/components/landing/ShelfVideo";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

// TLV Book Swap's web link, where an admin approves each person. Never a /join/ link, which lets
// anyone in at once. If an admin replaces the group's web link, change this too.
const JOIN = "/group-invite/19ed689f146b45c781c22cc92b0d8190";

export default function TelAviv() {
  const [deposits, setDeposits] = useState(false);
  useEffect(() => {
    api.functions.invoke("getPlatformStats").then((res) => setDeposits(!!res.data?.deposits)).catch(console.error);
  }, []);

  return (
    <div className="min-h-[100dvh] bg-background">
      <nav className="max-w-md mx-auto px-5 h-14 flex items-center gap-2">
        <Link to="/" className="flex items-center gap-2">
          <LogoMark className="w-7 h-7" />
          <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
        </Link>
        <LanguageToggle className="ms-auto" />
      </nav>
      <main className="max-w-md mx-auto px-5 pt-2 pb-10">
        <div className="rounded-2xl overflow-hidden bg-[#1f4c38] pt-5">
          <img src="/tel-aviv.svg" alt="" width="216" height="94" className="w-full h-auto block" />
        </div>
        <h1 className="mt-6 text-3xl font-medium leading-tight text-balance">{t("Borrow and lend books in Tel Aviv")}</h1>
        <p className="mt-3 text-muted-foreground">{t("Join a free group of readers. See the books they share, ask for one, and arrange to pick it up.")}</p>
        <Button size="lg" className="mt-6 w-full h-14 rounded-xl text-base" asChild>
          <Link to={JOIN}>{t("Ask to join")}</Link>
        </Button>
        <p className="mt-2.5 text-center text-sm text-muted-foreground">{t("An admin says yes or no to each person.")}</p>
        <div className="mt-8 pb-5"><ShelfVideo /></div>
        <dl className="mt-6 space-y-5 border-t border-border pt-6">
          <Answer q={t("Who gets my books?")}>{t("You choose which books to share, and say yes or no to each request.")}</Answer>
          <Answer q={t("What if a book doesn't come back?")}>
            {t("We remind the borrower.")}{deposits && <> {t("You can also ask someone who isn't your friend on Shelf for a deposit. If the book never comes back, it goes toward a new copy for you.")}</>}
          </Answer>
          <Answer q={t("What if it comes back worn?")}>{t("It happens. Don't lend a book you'd hate to see come back worn. If something's wrong, you and the borrower sort it out together.")}</Answer>
        </dl>
      </main>
    </div>
  );
}

const Answer = ({ q, children }) => (
  <div>
    <dt className="font-medium">{q}</dt>
    <dd className="mt-1 text-muted-foreground">{children}</dd>
  </div>
);
