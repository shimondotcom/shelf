import { motion } from "framer-motion";
import { Check, Bell } from "lucide-react";
import { lang, rich, t } from "@/i18n";

// Hero illustration: a real-looking shelf of spines, one book "out on loan",
// plus two floating cards that show what Shelf does (requests + reminders).
const SPINES = [
  { t: t("Middlemarch"), h: 92, w: 30, c: "bg-primary", tc: "text-primary-foreground" },
  { t: t("Persuasion"), h: 80, w: 24, c: "bg-marigold", tc: "text-ink" },
  { t: t("Walden"), h: 86, w: 22, c: "bg-[#E9DCC4]", tc: "text-ink" },
  { t: t("Jane Eyre"), h: 96, w: 34, c: "bg-clay", tc: "text-white" },
  { t: "", h: 0, w: 30, gap: true },
  { t: t("Dubliners"), h: 78, w: 22, c: "bg-[#2E3A4B]", tc: "text-[#F3EBDD]" },
  { t: t("Emma"), h: 84, w: 26, c: "bg-[#C9D8C5]", tc: "text-ink" },
  { t: t("The Odyssey"), h: 94, w: 30, c: "bg-[#7A4B2A]", tc: "text-[#F3EBDD]" },
  { t: t("Frankenstein"), h: 88, w: 24, c: "bg-ink", tc: "text-marigold" },
];

// Sideways, as on a real spine. Chinese stands upright instead, one character per line.
const TITLE = lang === "zh"
  ? { className: "leading-[1.15] break-all", style: { width: "1em" } }
  : { className: "whitespace-nowrap", style: { writingMode: "vertical-rl", transform: "rotate(180deg)" } };

function Spine({ s, i }) {
  if (s.gap) {
    return (
      <div className="relative z-20 self-end" style={{ width: s.w, height: 96 }}>
        <div className="absolute inset-x-0 bottom-0 h-full rounded-sm border-2 border-dashed border-primary/30" />
        <span className="absolute -top-8 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow">
          {t("with Sam")}
        </span>
      </div>
    );
  }
  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.15 + i * 0.05, type: "spring", stiffness: 180, damping: 18 }}
      className={`relative self-end rounded-[3px] ${s.c} dark:ring-1 dark:ring-white/10 shadow-[inset_-3px_0_0_rgba(0,0,0,0.12),inset_2px_0_0_rgba(255,255,255,0.15)] flex items-center justify-center overflow-hidden`}
      style={{ width: s.w, height: s.h * 1.9 }}
    >
      <span className="absolute top-2 inset-x-1 h-px bg-current opacity-20" />
      <span
        className={`font-fraunces text-[11px] font-semibold ${lang === "zh" ? "" : "tracking-wide"} ${s.tc} ${TITLE.className}`}
        style={TITLE.style}
      >
        {s.t}
      </span>
      <span className="absolute bottom-2 inset-x-1 h-px bg-current opacity-20" />
    </motion.div>
  );
}

export default function ShelfIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-[460px] select-none" aria-hidden="true">
      {/* soft backdrop */}
      <div className="absolute -inset-6 sm:-inset-10 rounded-[40px] bg-accent/70 rotate-[-2deg]" />
      <div className="absolute -inset-6 sm:-inset-10 rounded-[40px] paper-grain opacity-60" />

      <div className="relative rounded-3xl bg-card border border-border shadow-xl shadow-primary/5 px-5 pt-5 pb-6 sm:px-7">
        <div className="mb-12">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground font-semibold">{t("Maya's shelf")}</p>
          <p className="font-fraunces text-lg font-semibold">{t("Home · 128 books")}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{t("Shared with 6 friends")}</p>
        </div>

        {/* the shelf */}
        <div className="flex items-end justify-center gap-[3px] px-1">
          {SPINES.map((s, i) => <Spine key={i} s={s} i={i} />)}
        </div>
        <div className="h-3 rounded-b-md bg-[#B98D5E] shadow-[0_6px_0_-2px_#8E6A45]" />
      </div>

      {/* floating: borrow request */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.8 }}
        className="absolute -start-3 sm:-start-12 -bottom-10 w-[220px] rounded-2xl bg-card border border-border shadow-lg p-3 animate-float-slow"
      >
        <p className="text-[12px] leading-snug">
          {rich("<0>Sam</0> wants to borrow <1>Persuasion</1>", {}, [<span className="font-semibold" />, <span className="font-fraunces italic" />])}
        </p>
        <div className="mt-2 flex gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
            <Check className="w-3 h-3" /> {t("Approve")}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">{t("Not now")}</span>
        </div>
      </motion.div>

      {/* floating: reminder */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 1.1 }}
        className="absolute -end-2 sm:-end-8 lg:-end-2 xl:-end-8 -top-8 w-[210px] rounded-2xl bg-ink text-[#F3EBDD] shadow-lg ring-1 ring-white/10 p-3"
        style={{ animation: "float 8s ease-in-out 1s infinite" }}
      >
        <div className="flex items-start gap-2">
          <span className="mt-0.5 rounded-full bg-marigold/20 p-1"><Bell className="w-3 h-3 text-marigold" /></span>
          <p className="text-[12px] leading-snug">
            {rich("<0>Moby-Dick</0> is due back Friday. We'll nudge Sam for you.", {}, [<span className="font-fraunces italic" />])}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
