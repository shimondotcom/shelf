import { useEffect, useRef, useState } from "react";
import { ChevronDown, Handshake, Plus, Undo2, Users } from "lucide-react";
import LandingHeader from "@/components/landing/LandingHeader";
import { Beta, BetaNote, PhotoWay, WAYS } from "@/components/PhotoWays";
import TextDewey from "@/components/landing/TextDewey";
import SiteFooter from "@/components/SiteFooter";
import { api } from "@/api/client";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { inviteOnly } from "@/lib/waitlist";

const STEPS = [
  {
    icon: Plus,
    title: t("Put your books on Shelf"),
    body: t("Text Dewey a photo of your books on WhatsApp: the covers, the barcodes on the backs, or a whole shelf. On the website you can also scan a barcode or search by title."),
  },
  {
    icon: Users,
    title: t("Invite your people"),
    body: t("Friends, family, your book club, the office. Your shelf is private: only your friends and groups you join can see it.") + " " + t("Readers near you see your books only if you turn that on."),
  },
  {
    icon: Handshake,
    title: t("Lend and borrow"),
    body: t("Friends tap “Borrow”, you approve, and you hand the book over. Shelf records who has it and when it's due."),
  },
  {
    icon: Undo2,
    title: t("Get it back"),
    body: t("Shelf sends the reminders so you don't have to. Borrowers can ask for more time, and you get the book back."),
  },
];

const FAQ = [
  { q: t("Do I need to download an app?"), a: t("No. Text Dewey on WhatsApp and your number becomes your account. To see your shelf and any borrow requests on the website, text him “link” and he sends you a one-tap sign-in link. You can also skip WhatsApp and use shelf.is in your browser.") },
  { q: t("How much does Shelf cost?"), a: t("Lending, borrowing and photo scans with Dewey are free. The free plan includes one lending group you run. Shelf Plus ($4 a month or $36 a year) lets you run as many groups as you like on shelf.is and pays for hosting it. These plans are only for the hosted site: if you run your own copy of the open source code, it is free and unlimited. We don't sell your data.") },
  { q: t("Do I have to lend books to borrow?"), a: t("Not to borrow from friends. From other people in your groups, you can ask for a first book right away. Before the second, we ask for a photo of some books you'd lend, and you say yes or no each time someone asks for one. If you have no books to lend, just say so and borrow anyway.") },
  { q: t("Who can see my books?"), a: t("Only people you're connected with, and members of lending groups you join. You can also share a link to one of your shelves if you want to.") + " " + t("Readers near you see your books only if you turn that on.") + " " + t("An admin of a lending group can add their friends on Shelf to it. We tell you when that happens, and you can leave at any time.") + " " + t("Members of a group can share its invite link, and whoever uses it is in the group right away. An admin can limit that to admins.") },
  { q: t("Can I borrow from people near me?"), a: t("Yes, without knowing anyone. Under Browse, Shelves is a map: green circles are neighborhoods where people lend from home, and yellow pins are street bookcases, where books are free to take. Open a circle to see its books and ask for one. Its owner says yes or no.") + " " + t("To lend to readers near you yourself, turn it on next to the map or on your Profile page. They see your initials and a circle around your whole neighborhood or town, never your name or address.") },
  { q: t("How do I start a group?"), a: t("On the Groups page, or tell Dewey \"start a group for\" and its name. A new group opens when 5 friends have joined, and we write the message you send them. Until then you can all add books and see what's waiting. After that you can borrow from each other.") },
  { q: t("Can two people share one shelf?"), a: t("Yes, for example a couple. Pick \"Share with someone at home\" in the three-dot menu on My shelf, or tell Dewey \"share my shelf with\" and their name. Once they say yes, you both see all your books, and either of you can add, lend and remove them.") + " " + t("Friends and groups of either of you will see the books of both, with your names and area. Hidden books, the page you're on and your chats with Dewey stay private.") + " " + t("You can stop at any time, and each of you keeps the books you added.") },
  { q: t("What if a book doesn't come back?"), a: t("Every loan has a due date. Shelf reminds the borrower before it's due, on the day, and afterwards if it's late, so you never have to send the awkward message. You can always see who has what.") },
  { q: t("Can I lend to someone who isn't on Shelf?"), a: t("Yes. Enter their email when you lend the book. They get a short note to confirm, and the same reminders, without needing an account.") },
  { q: t("Is Shelf open source?"), a: t("Yes. All of Shelf's code is public on GitHub (github.com/shimondotcom/shelf) under the AGPL license. You can read it, suggest changes, or run your own copy.") },
  { q: t("Is this for e-books?"), a: t("No. Shelf is for the paper books on your shelves.") },
  { q: t("How do I add a lot of books quickly?"), a: t("Leave them on the bookcase and photograph the spines (this is in beta): one shelf per photo, up to about 30 books, and as many photos as you need. A book that's in two photos is added once. Or lay up to 10 books flat and photograph the covers or the backs. Send the photos to Dewey on WhatsApp or add them on the website, where you can also scan barcodes or search by title.") },
];

// Shown only where deposits are switched on (DEPOSITS_ENABLED).
const DEPOSIT_FAQ = { q: t("Can I lend to people I don't know?"), a: t("Yes, to people in your lending groups and people who joined with your invite link. You can ask for a deposit when you approve the loan. They save a card, and nothing is charged unless the book never comes back. If that happens, we use the deposit to get you a replacement copy. Friends you know never pay a deposit.") + " " + t("You can also turn on lending to readers near you. With them a deposit is the usual way, and you can leave it out.") };

// Only while Shelf is invite-only (INVITE_ONLY_SINCE).
const INVITE_FAQ = { q: t("How do I join?"), a: t("Shelf is invite-only for now. A friend's invite link, or the link of a lending group, lets you in right away. Without one, text Dewey or sign up here, and you're on the waitlist.") };

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-border">
      <button
        className="w-full flex items-center justify-between gap-4 py-5 text-start min-touch"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="font-fraunces text-lg md:text-xl font-medium">{q}</span>
        <ChevronDown className={cn("w-5 h-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100 pb-5" : "grid-rows-[0fr] opacity-0")}>
        <p className="overflow-hidden text-muted-foreground leading-relaxed">{a}</p>
      </div>
    </div>
  );
}

// Opens the page at the section in the address (/#faq). The browser can't do it: the section isn't
// there yet when it looks. `ready` changes as parts above it load, which would push it down again.
function useScrollToSection(ready) {
  const scrolledAway = useRef(false);
  useEffect(() => {
    const stop = () => { scrolledAway.current = true; };
    const events = ["wheel", "touchmove", "keydown", "pointerdown"];
    events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, stop));
  }, []);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id && !scrolledAway.current) document.getElementById(id)?.scrollIntoView();
  }, [ready]);
}

// Everything the homepage leaves out: the steps, Dewey, and the questions people ask.
export default function HowItWorks() {
  const [deposits, setDeposits] = useState(false);
  const [damage, setDamage] = useState(false); // deposits also cover damage (DAMAGE_COVER_ENABLED)
  useEffect(() => {
    api.functions.invoke("getPlatformStats").then((res) => { setDeposits(!!res.data?.deposits); setDamage(!!res.data?.damage); }).catch(console.error);
  }, []);
  useScrollToSection(deposits);

  // Right after "What if a book doesn't come back?".
  const questions = deposits ? [...FAQ.slice(0, 4), damage ? { ...DEPOSIT_FAQ, a: `${DEPOSIT_FAQ.a} ${t("If it comes back badly damaged, you can ask the borrower to pay for another copy. Their card is charged for that only if they agree.")}` } : DEPOSIT_FAQ, ...FAQ.slice(4)] : FAQ;
  const faq = inviteOnly() ? [INVITE_FAQ, ...questions] : questions;

  return (
    <div className="min-h-screen bg-background">
      <LandingHeader />
      <main>
        <section className="max-w-6xl mx-auto safe-x pt-8 md:pt-14">
          <h1 className="font-fraunces text-4xl md:text-6xl font-semibold tracking-[-0.02em] text-balance">{t("How it works")}</h1>
          <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
            {STEPS.map((s) => (
              <li key={s.title}>
                <s.icon className="w-6 h-6 text-primary" />
                <h2 className="mt-4 font-fraunces text-xl font-semibold">{s.title}</h2>
                <p className="mt-2 text-muted-foreground leading-relaxed">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="photos" className="scroll-mt-8 max-w-6xl mx-auto safe-x pt-20 md:pt-28">
          <h2 className="font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">{t("Three ways to photograph your books")}</h2>
          <p className="mt-4 text-muted-foreground text-base md:text-lg leading-relaxed">{t("Send the photo to Dewey on WhatsApp, or add it on the website.")}</p>
          <ul className="mt-10 grid md:grid-cols-3 gap-x-8 gap-y-10">
            {WAYS.map((w) => (
              <li key={w.id}>
                <PhotoWay id={w.id} className="shadow-sm" />
                <h3 className="mt-4 flex items-center gap-2 font-fraunces text-xl font-semibold">{w.title}{w.beta && <Beta />}</h3>
                <p className="mt-2 text-muted-foreground leading-relaxed">{w.text}</p>
                {w.beta && <BetaNote className="mt-2" />}
              </li>
            ))}
          </ul>
        </section>

        <TextDewey />

        <section id="faq" className="scroll-mt-8 max-w-3xl mx-auto safe-x pb-16 md:pb-24">
          <h2 className="mb-8 font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">{t("Good questions, short answers")}</h2>
          <div className="border-t border-border">
            {faq.map((f) => <FaqItem key={f.q} {...f} />)}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
