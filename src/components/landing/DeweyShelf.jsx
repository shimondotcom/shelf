import { motion } from "framer-motion";
import { lang, t } from "@/i18n";

// The homepage's one picture: a short shelf of books with Dewey standing among them.
// Smaller on short screens, so the whole page fits without scrolling.
const DEWEY = "dewey";
const SHELF = [
  { title: t("Middlemarch"), h: 138, w: 28, color: "bg-primary text-primary-foreground" },
  { title: t("Persuasion"), h: 118, w: 24, color: "bg-marigold text-ink" },
  { title: t("Jane Eyre"), h: 146, w: 32, color: "bg-clay text-white" },
  DEWEY,
  { title: t("Dubliners"), h: 116, w: 24, color: "bg-[#2E3A4B] text-[#F3EBDD]" },
  { title: t("The Odyssey"), h: 142, w: 30, color: "bg-[#7A4B2A] text-[#F3EBDD]" },
  { title: t("Emma"), h: 124, w: 26, color: "bg-[#C9D8C5] text-ink" },
];

// Sideways, as on a real spine. Chinese stands upright instead, one character per line.
const TITLE = lang === "zh"
  ? { className: "leading-[1.15] break-all", style: { width: "1em" } }
  : { className: "whitespace-nowrap", style: { writingMode: "vertical-rl", transform: "rotate(180deg)" } };

export default function DeweyShelf() {
  return (
    <div className="inline-block select-none [@media(max-height:760px)]:[zoom:0.72]" aria-hidden="true">
      <div className="flex items-end justify-center gap-[3px] px-4">
        {SHELF.map((book, i) => (
          <motion.div
            key={i}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: i * 0.05, type: "spring", stiffness: 180, damping: 18 }}
            className={book === DEWEY
              ? "px-2 pb-1 text-[52px] leading-none"
              : `flex items-center justify-center overflow-hidden rounded-t-[3px] shadow-[inset_-3px_0_0_rgba(0,0,0,0.12),inset_2px_0_0_rgba(255,255,255,0.15)] ${book.color}`}
            style={book === DEWEY ? undefined : { width: book.w, height: book.h }}
          >
            {book === DEWEY ? "🤓" : (
              <span className={`font-fraunces text-[11px] font-semibold ${TITLE.className}`} style={TITLE.style}>{book.title}</span>
            )}
          </motion.div>
        ))}
      </div>
      <div className="h-2.5 rounded-[3px] bg-[#B98D5E]" />
    </div>
  );
}
