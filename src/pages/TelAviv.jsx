// /tlv: what the QR code on the posters around Tel Aviv opens, so this address can never change.
// Whoever scans it has never heard of Shelf: what it is, one button, the video (Shimon), and the two things people
// worry about when they lend a book. Promise only what Shelf does, and never say it's free:
// a fee may come for people who aren't friends (Shimon).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { LogoMark } from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import BookWorth from "@/components/landing/BookWorth";
import ShelfVideo from "@/components/landing/ShelfVideo";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

// TLV Book Swap's web link, where an admin approves each person. Never a /join/ link, which lets
// anyone in at once. If an admin replaces the group's web link, change this too.
const JOIN = "/group-invite/19ed689f146b45c781c22cc92b0d8190";

// One column on a phone, two on a computer.
const WIDTH = "max-w-md lg:max-w-6xl mx-auto px-5 lg:px-8";

export default function TelAviv() {
  const [deposits, setDeposits] = useState(false);
  useEffect(() => {
    api.functions.invoke("getPlatformStats").then((res) => setDeposits(!!res.data?.deposits)).catch(console.error);
  }, []);

  return (
    <div className="min-h-[100dvh] bg-background">
      <nav className={`${WIDTH} h-14 lg:h-16 flex items-center gap-2`}>
        <Link to="/" className="flex items-center gap-2">
          <LogoMark className="w-7 h-7" />
          <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
        </Link>
        <LanguageToggle className="ms-auto" />
      </nav>
      <main className="pt-2 pb-10 lg:pt-0 lg:pb-16">
        {/* On a computer this is the poster lying down: a green band, words on one side and the city on the other. */}
        <div className="lg:bg-[#1f4c38] lg:overflow-x-clip">
          <div className={`${WIDTH} lg:grid lg:grid-cols-2 lg:gap-12`}>
            <div className="rounded-2xl overflow-hidden bg-[#1f4c38] pt-5 lg:order-2 lg:rounded-none lg:self-end lg:pt-10 lg:overflow-visible">
              <div className="relative">
                {/* The sand in the picture, carried on to both edges of the screen. */}
                <div className="hidden lg:block absolute bottom-0 -inset-x-[100vw] h-[8.51%] bg-[#ecd2a0]" />
                <img src="/tel-aviv.svg" alt="" width="216" height="94" className="relative w-full h-auto block" />
              </div>
            </div>
            <div className="lg:self-center lg:py-12 lg:text-[#f7f3ea]">
              <h1 className="mt-6 lg:mt-0 text-3xl lg:text-5xl font-medium leading-tight lg:leading-[1.1] text-balance">{t("Borrow and lend books in Tel Aviv")}</h1>
              <p className="mt-3 lg:mt-4 lg:max-w-md lg:text-lg text-muted-foreground lg:text-[#f7f3ea]/85">{t("Join a group of readers. See the books they share, ask for one, and arrange to pick it up.")}</p>
              <BookWorth beyond className="mt-3 lg:max-w-md font-medium text-primary lg:text-[#f7f3ea]" />
              <Button size="lg" className="mt-6 w-full h-14 rounded-xl text-base lg:w-auto lg:min-w-60 lg:px-10 lg:text-lg lg:bg-[#f7f3ea] lg:text-[#1f4c38] lg:hover:bg-white" asChild>
                <Link to={JOIN}>{t("Ask to join")}</Link>
              </Button>
              <p className="mt-2.5 text-center lg:text-start text-sm text-muted-foreground lg:text-[#f7f3ea]/75">{t("An admin says yes or no to each person.")}</p>
            </div>
          </div>
        </div>
        <div className={`${WIDTH} lg:grid lg:grid-cols-2 lg:gap-12 lg:items-center lg:pt-12`}>
          <div className="mt-8 lg:mt-0 pb-5 lg:[&>div]:!max-w-none"><ShelfVideo /></div>
          <dl className="mt-6 lg:mt-0 space-y-5 border-t border-border pt-6 lg:border-0 lg:pt-0">
            <Answer q={t("Who gets my books?")}>{t("You choose which books to share, and say yes or no to each request.")}</Answer>
            <Answer q={t("What if a book doesn't come back?")}>
              {t("We remind the borrower.")}{deposits && <> {t("You can also ask someone who isn't your friend on Shelf for a deposit. If the book never comes back, it goes toward a new copy for you.")}</>}
            </Answer>
            <Answer q={t("What if it comes back worn?")}>{t("It happens. Don't lend a book you'd hate to see come back worn. If something's wrong, you and the borrower sort it out together.")}</Answer>
          </dl>
        </div>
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
