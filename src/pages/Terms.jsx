import React from "react";
import { Link } from "react-router-dom";
import SiteFooter from "@/components/SiteFooter";

const Section = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

export default function Terms() {
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <Link to="/" className="font-semibold text-foreground">Shelf</Link>
        </div>
      </nav>
      <main className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Terms of Service</h1>
          <p className="text-sm text-muted-foreground">Last updated December 21, 2026</p>
        </header>

        <Section title="Who we are">
          <p>The hosted Shelf service at shelf.is (including Dewey, Shelf's assistant on WhatsApp) is run by Ageless Industries, LLC ("we", "us"). By using it you agree to these terms. Shelf's code is open source under the AGPL-3.0 license; these terms cover only the service we host, not copies you run yourself.</p>
        </Section>

        <Section title="Using Shelf">
          <p>Shelf helps friends lend and borrow physical books. Loans are between you and the people you lend to or borrow from. We keep track of them, but we are not part of the loan and are not responsible for lost, late or damaged books.</p>
          <p>Please don't use Shelf to break the law, harass people, send spam, or upload things you don't have the right to share. We may suspend accounts that do.</p>
        </Section>

        <Section title="Your content">
          <p>You keep ownership of what you add, such as your books, photos and reviews. You let us store and show it to the people you choose so Shelf can work. Our <Link className="text-primary hover:underline" to="/privacy">Privacy Policy</Link> explains how we handle your information.</p>
        </Section>

        <Section title="Free plan and Shelf Plus">
          <p>Shelf is free to use, with the limits shown on the <Link className="text-primary hover:underline" to="/plan">pricing page</Link>. Shelf Plus is an optional paid subscription, billed monthly or yearly in advance through Stripe, and renews automatically until you cancel.</p>
          <p>You can cancel any time from your plan page; Plus stays on until the end of the period you already paid for. Payments are not refunded for partial periods, except where the law requires it. If we change the price, we will tell you before it applies to your next renewal.</p>
        </Section>

        <Section title="Changes and availability">
          <p>We work to keep Shelf running, but it is provided "as is", without warranties, and it may sometimes be unavailable. To the extent the law allows, our total liability to you is limited to the amount you paid us in the 12 months before the claim.</p>
          <p>We may update these terms. If a change is significant, we will let you know by email or in the app before it takes effect.</p>
        </Section>

        <Section title="Contact">
          <p>Questions: <a className="text-primary hover:underline" href="mailto:hello@shelf.is">hello@shelf.is</a></p>
        </Section>
      </main>
      <SiteFooter />
    </div>
  );
}
