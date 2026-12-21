import React from "react";
import { Link } from "react-router-dom";
import SiteFooter from "@/components/SiteFooter";

const Section = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <Link to="/" className="font-semibold text-foreground">Shelf</Link>
        </div>
      </nav>
      <main className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground">Last updated December 21, 2026</p>
        </header>

        <Section title="What Shelf is">
          <p>Shelf helps friends lend and borrow physical books. The hosted service at shelf.is is run by Ageless Industries, LLC ("we"). This policy explains what we store to make that work and who helps us run it.</p>
        </Section>

        <Section title="What we collect">
          <p><strong>Account details:</strong> your email address and name. If you sign in with Google, we receive your name, email address and profile picture from Google. We do not receive your Google password.</p>
          <p><strong>Things you add:</strong> your books (including photos you upload or take of your shelf), your shelves and their location or address if you add one, your friends and groups, loans, waitlists, reviews, and an optional phone number and bio.</p>
          <p><strong>Email preferences:</strong> which emails you have unsubscribed from.</p>
        </Section>

        <Section title="How we use it">
          <p>Only to run Shelf: showing your books to the people you choose, tracking loans, and sending loan reminders, friend invitations and digests. You can unsubscribe from non-essential emails using the link in any email.</p>
          <p>We do not sell your data and we do not show ads.</p>
        </Section>

        <Section title="Who sees your information">
          <p>Your shelf is private to the friends and groups you connect with unless you make it public. People you lend to or borrow from see the details needed for that loan, such as your name and the book.</p>
        </Section>

        <Section title="Services we use">
          <p>Shelf relies on these providers, who process data on our behalf: Supabase (database, sign-in and file storage), Vercel (hosting), Resend (email delivery), Google (Google sign-in and address search), ISBNdb (book details), Anthropic's Claude via Vercel (reading book titles from shelf photos you choose to scan), and Stripe (payments for Shelf Plus; we never see or store your card number).</p>
        </Section>

        <Section title="Deleting your account">
          <p>You can delete your account from your profile page. You can also email us and we will delete your account and the information tied to it.</p>
        </Section>

        <Section title="Contact">
          <p>Questions or requests: <a className="text-primary hover:underline" href="mailto:hello@shelf.is">hello@shelf.is</a></p>
        </Section>
      </main>
      <SiteFooter />
    </div>
  );
}
