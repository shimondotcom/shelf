import { motion } from "framer-motion";
import { MessageCircle } from "lucide-react";
import DeweyQr from "@/components/landing/DeweyQr";
import { Button } from "@/components/ui/button";
import { lang, t } from "@/i18n";
import { DEWEY_PHONE, DEWEY_URL } from "@/lib/dewey";
import { cn } from "@/lib/utils";

// The first message is already typed in, in the visitor's language: Dewey answers in
// the language people write to him in. DeweyQr.jsx holds the same links as QR codes.
const CHAT_URLS = {
  en: DEWEY_URL,
  he: `${DEWEY_URL.split("?")[0]}?text=${encodeURIComponent("היי דיואי")}`,
};

// Dewey's side is worded like his real replies (server/agent/conversation.js, find.js).
// He only writes in English for now, so the example chat isn't translated.
const CHAT = [
  { me: true, photo: true },
  { text: "✓ Added 4 books: Emma, Walden, Dubliners, Middlemarch." },
  { me: true, text: "anyone have Piranesi?" },
  { text: "📚 Maya has Piranesi. Want me to ask to borrow it?" },
  { me: true, text: "yes" },
  { text: "✓ Asked Maya for Piranesi." },
];

const BAR_WIDTHS = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2];

// Four books lying face down, barcodes up: the photo Dewey reads best.
function BackCoversPhoto() {
  return (
    <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#B98D5E] p-2.5">
      {["bg-primary", "bg-clay", "bg-[#2E3A4B]", "bg-[#7A4B2A]"].map((color) => (
        <div key={color} className={cn("aspect-[2/3] w-11 sm:w-12 rounded-[3px] p-1.5 flex flex-col shadow", color)}>
          <span className="h-0.5 w-full rounded bg-white/50" />
          <span className="mt-1 h-0.5 w-4/5 rounded bg-white/50" />
          <span className="mt-1 h-0.5 w-full rounded bg-white/50" />
          <span className="mt-auto self-end flex h-4 items-stretch gap-px bg-white p-0.5">
            {BAR_WIDTHS.map((w, i) => <span key={i} className={i % 2 ? "bg-white" : "bg-black"} style={{ width: w / 1.5 }} />)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function TextDeweyButton({ className, ...props }) {
  return (
    <Button size="lg" className={cn("h-12 rounded-full px-7 text-base gap-2", className)} asChild {...props}>
      <a href={CHAT_URLS[lang]} target="_blank" rel="noopener noreferrer">
        <MessageCircle className="w-4 h-4" /> {t("Text Dewey on WhatsApp")}
      </a>
    </Button>
  );
}

export default function TextDewey() {
  return (
    <section id="dewey" className="scroll-mt-20 max-w-6xl mx-auto safe-x py-20 md:py-28 grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-12 md:gap-16 items-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary mb-3">{t("No app to download")}</p>
        <h2 className="font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">
          {t("Meet Dewey 🤓, the librarian you can text")}
        </h2>
        <p className="mt-4 text-muted-foreground text-base md:text-lg leading-relaxed">
          {t("Lay a few books face down, take a photo of the backs, and send it to Dewey on WhatsApp. He puts them on your shelf. Then ask him who has the book you want to read next.")}
        </p>
        <p className="mt-4 text-muted-foreground text-base md:text-lg leading-relaxed">
          {t("Your number is your account, so there's no app, form or password.")}
        </p>
        {lang === "he" && <p className="mt-4 text-sm text-muted-foreground">{t("For now, Dewey writes in English.")}</p>}
        <div className="mt-8 flex items-center gap-6">
          <DeweyQr label={t("QR code that opens a WhatsApp chat with Dewey")} className="hidden lg:block w-32 h-32 shrink-0 rounded-xl border border-border" />
          <div>
            <p className="hidden lg:block mb-3 font-medium">{t("Scan with your phone, or")}</p>
            <TextDeweyButton />
            <p className="mt-3 text-sm text-muted-foreground"><bdi dir="ltr">{DEWEY_PHONE}</bdi></p>
          </div>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        dir="ltr"
        aria-hidden="true"
        className="mx-auto w-full max-w-[420px] rounded-3xl bg-card border border-border shadow-xl shadow-primary/5 overflow-hidden select-none"
      >
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="w-10 h-10 rounded-full bg-accent flex items-center justify-center text-xl">🤓</span>
          <div>
            <p className="font-semibold leading-tight">Dewey</p>
            <p className="text-xs text-muted-foreground">WhatsApp</p>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 bg-secondary/60 px-4 py-5">
          {CHAT.map((m, i) => (
            <div
              key={i}
              className={cn(
                "max-w-[85%] rounded-2xl text-[15px] leading-snug",
                m.photo ? "p-1.5" : "px-3.5 py-2.5",
                m.me ? "self-end bg-primary text-primary-foreground rounded-br-md" : "self-start bg-card border border-border rounded-bl-md",
              )}
            >
              {m.photo ? <BackCoversPhoto /> : m.text}
            </div>
          ))}
        </div>
      </motion.div>
    </section>
  );
}
