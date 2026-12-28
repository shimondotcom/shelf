import { useState } from "react";
import { Check, Copy } from "lucide-react";
import LandingHeader from "@/components/landing/LandingHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { rich, t } from "@/i18n";

const ADDRESS = "https://shelf.is/mcp";
// The same in every language: other developers report that Muse understands this wording.
const MUSE_MESSAGE = `Create a custom connector for a remote MCP server called Shelf at ${ADDRESS}. It uses OAuth.`;

function CopyBox({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Could not copy", e); // One click on the text selects all of it.
    }
  };
  return (
    <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-card p-2 ps-4">
      <p dir="ltr" className="flex-1 min-w-0 py-1.5 text-left text-sm text-foreground break-words select-all">{text}</p>
      <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={copy}
        title={copied ? t("Copied") : t("Copy")} aria-label={copied ? t("Copied") : t("Copy")}>
        {copied ? <Check className="w-4 h-4 text-primary" /> : <Copy className="w-4 h-4" />}
      </Button>
    </div>
  );
}

function Steps({ id, title, steps, note }) {
  return (
    <section id={id} className="mt-12">
      <h2 className="font-fraunces text-2xl font-semibold">{title}</h2>
      <ol className="mt-5 space-y-5">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-4">
            <span className="flex items-center justify-center w-7 h-7 shrink-0 rounded-full bg-accent text-sm font-semibold text-accent-foreground" aria-hidden="true">{i + 1}</span>
            <div className="flex-1 min-w-0 pt-0.5 leading-relaxed">{step}</div>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-sm text-muted-foreground leading-relaxed">{note}</p>
    </section>
  );
}

// /assistants: how to connect Muse or Claude to a Shelf account (server/assistants.js).
export default function Assistants() {
  const ask = t("Start a new chat and ask: “Which books can I borrow on Shelf?”");
  const allow = t("Allow");
  return (
    <div className="min-h-screen bg-background">
      <LandingHeader />
      <main className="max-w-2xl mx-auto safe-x pt-8 md:pt-14 pb-10">
        <h1 className="font-fraunces text-4xl md:text-5xl font-semibold tracking-[-0.02em] text-balance">{t("Shelf in Muse and Claude")}</h1>
        <p className="mt-4 text-lg text-muted-foreground leading-relaxed">
          {t("Connect Meta's Muse or Claude to your Shelf. Then you can ask it which of your friends has a book, and have it ask them to lend it to you.")}
        </p>

        <Steps id="muse" title="Muse" note={t("Do this in the Muse app, not on WhatsApp. Not every Muse account can add connectors yet.")} steps={[
          <>{t("Open the Muse app and send it this message:")}<CopyBox text={MUSE_MESSAGE} /></>,
          t("When it opens Shelf, sign in if you're asked to, and tap “{allow}”.", { allow }),
          ask,
        ]} />

        <Steps id="claude" title="Claude" note={t("It works in the Claude app on your phone too. The free Claude plan allows one custom connector.")} steps={[
          rich("On a computer, open <0>Claude's connectors page</0>, press “+ Add” and then “Add custom connector”.", {},
            [<a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4" />]),
          <>{t("Paste this address and press “Continue”:")}<CopyBox text={ADDRESS} /></>,
          t("Leave the rest as it is and press “Add”. When Claude opens Shelf, sign in if you're asked to, and tap “{allow}”.", { allow }),
          ask,
        ]} />

        <section className="mt-12">
          <h2 className="font-fraunces text-2xl font-semibold">{t("What it can and can't do")}</h2>
          <ul className="mt-5 space-y-3 list-disc ps-5 leading-relaxed">
            <li>{t("It can search the books your friends and groups lend, and see who has them. The company behind it (Meta or Anthropic) gets those titles, authors and names.")}</li>
            <li>{t("It can ask to borrow a book for you. It should always check with you first.")} {t("Keep it set to ask you before it sends anything.")}</li>
            <li>{t("It can't see anyone's email address, phone number or where they live, or change your shelf.")}</li>
            <li>{t("To add books, lend them or get reminders, keep texting Dewey.")}</li>
          </ul>
          <p className="mt-5 text-sm text-muted-foreground">{t("It stays connected for 90 days. You can disconnect it on your Profile page at any time.")}</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
