import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MessageCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import DeweyQr from "@/components/landing/DeweyQr";
import { Button } from "@/components/ui/button";
import { lang, t } from "@/i18n";
import { DEWEY_PHONE, deweyChatUrl } from "@/lib/dewey";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";
import { rememberNext, signInUrl, signsInByLink } from "@/lib/whatsappSignIn";

// Dewey's side is worded like his real replies (server/agent/), in every language.
const CHAT = [
  { me: true, photo: true },
  { text: t("✓ Added 4 books: Emma, Walden, Dubliners, Middlemarch.") },
  { me: true, text: t("anyone have Piranesi?") },
  { text: t("📚 Maya has Piranesi. Want me to ask to borrow it?") },
  { me: true, text: t("yes") },
  { text: t("✓ Asked Maya for Piranesi.") },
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
      <a href={deweyChatUrl(lang)} target="_blank" rel="noopener noreferrer">
        <MessageCircle className="w-4 h-4" /> {t("Text Dewey on WhatsApp")}
      </a>
    </Button>
  );
}

// Texting Dewey doesn't sign this browser in, and we can't tell a member from someone new,
// so whoever comes back to the page after opening the chat is asked if they want that too.
export function SignInToo({ className }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const card = useRef(null);
  // On a small phone it would open below the edge of the screen.
  useEffect(() => { card.current?.scrollIntoView({ block: "nearest" }); }, []);
  if (isAuthenticated) return null;

  const start = (e) => {
    if (signsInByLink()) rememberNext("/dashboard"); // the link itself opens WhatsApp
    else e.preventDefault();
    navigate("/login?with=whatsapp");
  };

  return (
    <div ref={card} role="status" className={cn("scroll-mb-4 w-fit max-w-full rounded-2xl border border-border bg-card px-5 py-4 text-center", className)}>
      <p className="font-medium">{t("Want to use Shelf on the website too?")}</p>
      <Button variant="outline" className="mt-3 h-11 rounded-full px-5" asChild>
        <a href={signInUrl()} target="_blank" rel="noopener noreferrer" onClick={start}>{t("Sign in with WhatsApp")}</a>
      </Button>
    </div>
  );
}

export default function TextDewey() {
  const [texted, setTexted] = useState(false);
  return (
    <section id="dewey" className="scroll-mt-20 max-w-6xl mx-auto safe-x py-20 md:py-28 grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-12 md:gap-16 items-center">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary mb-3">{t("No app to download")}</p>
        <h2 className="font-fraunces text-3xl md:text-[44px] leading-[1.08] font-semibold text-balance">
          {t("Meet Dewey 🤓, the librarian you can text")}
        </h2>
        <p className="mt-4 text-muted-foreground text-base md:text-lg leading-relaxed">
          {t("Lay a few books flat, take a photo of the covers or the backs, and send it to Dewey on WhatsApp. He puts them on your shelf. Then ask him who has the book you want to read next.")}
        </p>
        <p className="mt-4 text-muted-foreground text-base md:text-lg leading-relaxed">
          {t("Your number is your account, so there's no app, form or password.")}
        </p>
        <div className="mt-8 flex items-center gap-6">
          <DeweyQr label={t("QR code that opens a WhatsApp chat with Dewey")} className="hidden lg:block w-32 h-32 shrink-0 rounded-xl border border-border" />
          <div>
            <p className="hidden lg:block mb-3 font-medium">{t("Scan with your phone, or")}</p>
            <TextDeweyButton onClick={() => setTexted(true)} />
            <p className="mt-3 text-sm text-muted-foreground"><bdi dir="ltr">{DEWEY_PHONE}</bdi></p>
            {texted && <SignInToo className="mt-4" />}
          </div>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        aria-hidden="true"
        className="mx-auto w-full max-w-[420px] rounded-3xl bg-card border border-border shadow-xl shadow-primary/5 overflow-hidden select-none"
      >
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="w-10 h-10 rounded-full bg-accent flex items-center justify-center text-xl">🤓</span>
          <div>
            <p className="font-semibold leading-tight">{t("Dewey")}</p>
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
                m.me ? "self-end bg-primary text-primary-foreground rounded-ee-md" : "self-start bg-card border border-border rounded-es-md",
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
