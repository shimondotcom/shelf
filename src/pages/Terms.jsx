import React from "react";
import { Link } from "react-router-dom";
import SiteFooter from "@/components/SiteFooter";
import { rich, t } from "@/i18n";
import { useDamageCover } from "@/lib/damageCover";

const Section = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

export default function Terms() {
  const damage = useDamageCover();
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <Link to="/" className="font-semibold text-foreground">Shelf</Link>
        </div>
      </nav>
      <main className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("Terms of Service")}</h1>
          <p className="text-sm text-muted-foreground">{t("Last updated December 25, 2026")}</p>
        </header>

        <Section title={t("Who we are")}>
          <p>{t("The hosted Shelf service at shelf.is (including Dewey, Shelf's assistant on WhatsApp) is run by Ageless Industries, LLC (\"we\", \"us\"). By using it you agree to these terms. Shelf's code is open source under the AGPL-3.0 license; these terms cover only the service we host, not copies you run yourself.")}</p>
        </Section>

        <Section title={t("Who can use Shelf")}>
          <p>{t("You must be 18 or over to open a Shelf account, on the website or by texting Dewey. If you're a parent, you're welcome to keep your children's books on your own shelf.")}</p>
        </Section>

        <Section title={t("Using Shelf")}>
          <p>{t("Shelf helps friends lend and borrow physical books. Loans are between you and the people you lend to or borrow from. We keep track of them, but we are not part of the loan and are not responsible for lost, late or damaged books, except as described under Deposits.")}</p>
          <p>{t("Please don't use Shelf to break the law, harass people, send spam, or upload things you don't have the right to share. We may suspend accounts that do.")}</p>
        </Section>

        <Section title={t("Your content")}>
          <p>{rich("You keep ownership of what you add, such as your books, photos and reviews. You let us store and show it to the people you choose so Shelf can work. Our <0>Privacy Policy</0> explains how we handle your information.", {}, [<Link className="text-primary hover:underline" to="/privacy" />])}</p>
        </Section>

        <Section title={t("Free plan and Shelf Plus")}>
          <p>{rich("Shelf is free to use, with the limits shown on the <0>pricing page</0>. Shelf Plus is an optional paid subscription, billed monthly or yearly in advance through Stripe, and renews automatically until you cancel.", {}, [<Link className="text-primary hover:underline" to="/plan" />])}</p>
          <p>{t("You can cancel any time from your plan page; Plus stays on until the end of the period you already paid for. Payments are not refunded for partial periods, except where the law requires it. If we change the price, we will tell you before it applies to your next renewal.")}</p>
        </Section>

        <Section title={t("Deposits")}>
          <p>{t("When you borrow a book, the lender can ask for a deposit if you aren't friends on Shelf, or if you became friends through their invite link. You save a card with Stripe and nothing is charged at that point. The amount is shown before you save the card, and it is the most we can charge for that loan.")}</p>
          <p>{t("You can also save a card ahead of time on your Profile page. It's optional. When a lender asks for a deposit of up to {dollars} or {shekels}, that card is then used without asking you again, and we tell you. For a higher amount we ask you first. You can change or remove the card at any time, except while a deposit still needs it.", { dollars: "$20", shekels: "₪70" })}</p>
          <p>{t("If the lender reports, at least 14 days after the due date, that the book never came back, we tell you and give you 7 days to return it or answer. If you say you returned it, a person at Shelf decides. Otherwise we charge the deposit and use it to order the lender a replacement copy. Lenders receive a copy, not money, and if we can't find one at that price we will agree on something else with them.")}</p>
          {damage && <p>{t("If the page where you save your card says so, the lender can also ask you to pay for another copy when a book comes back badly damaged. They have 7 days after the book is back to report it, with a photo, and you have 7 days to answer. Your card is charged for damage only if you agree, and never more than the deposit. Shelf doesn't judge the condition of books: if you two don't agree, nothing is charged and it is between the two of you.")}</p>}
        </Section>

        <Section title={t("Changes and availability")}>
          <p>{t("We work to keep Shelf running, but it is provided \"as is\", without warranties, and it may sometimes be unavailable. To the extent the law allows, our total liability to you is limited to the amount you paid us in the 12 months before the claim.")}</p>
          <p>{t("We may update these terms. If a change is significant, we will let you know by email or in the app before it takes effect.")}</p>
        </Section>

        <Section title={t("Contact")}>
          <p>{rich("Questions: <0>hello@shelf.is</0>", {}, [<a className="text-primary hover:underline" href="mailto:hello@shelf.is" />])}</p>
        </Section>
      </main>
      <SiteFooter />
    </div>
  );
}
