// The three photos that add books: front covers, barcodes on the backs, and a whole shelf by its
// spines (in beta; Shimon, December 2026). Drawn without words, so they work in every language.
// PhotoWays shows them one after another, for the tour and the photo step; PhotoWay is one of them.
// public/dewey/photo-ways.jpg, which Dewey sends, is a still of the same drawings.
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { DEWEY_PHONE } from "@/lib/dewey";
import { cn } from "@/lib/utils";
import { rich, t } from "@/i18n";

export const WAYS = [
  { id: "covers", title: t("Front covers"), text: t("Lay up to 10 books flat with the covers showing.") },
  { id: "backs", title: t("Barcodes on the back"), text: t("Turn up to 10 books over. The barcode tells us the exact edition.") },
  { id: "shelf", title: t("A whole shelf"), text: t("Leave the books where they are and photograph the spines. One shelf per photo, up to about 30 books. If photos overlap, we skip the repeats."), beta: true },
];

const GREEN = "#1F4C38", CLAY = "#C4532F", NAVY = "#2E3A4B", GOLD = "#E0A544", SAGE = "#8A9A7B", PLUM = "#7A4968", TAN = "#B98B5E", CREAM = "#EFE4CF";
const FLAT = [GREEN, CLAY, GOLD, NAVY, PLUM, SAGE];
const BARS = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 1, 2, 3, 1];
// [colour, width, height, bands]
const SPINES = [
  [GREEN, 20, 104, 1], [CREAM, 15, 92, 0], [CLAY, 24, 112, 1], [NAVY, 17, 98, 0], [GOLD, 21, 88, 1], [PLUM, 15, 106, 0],
  [SAGE, 25, 100, 1], [CREAM, 18, 112, 1], [NAVY, 22, 94, 1], [CLAY, 14, 102, 0], [GREEN, 24, 90, 0], [TAN, 18, 108, 1],
];

const Tick = ({ i, className }) => (
  <span className={cn("photo-tick absolute flex items-center justify-center rounded-full bg-white shadow", className)} style={{ "--i": i }}>
    <Check className="w-3/4 h-3/4 text-[#1F4C38]" strokeWidth={3.5} />
  </span>
);

const Cover = ({ i }) => (
  <>
    <span className="absolute inset-x-[16%] top-[14%] h-[5%] rounded-full bg-white/85" />
    <span className="absolute inset-x-[26%] top-[23%] h-[5%] rounded-full bg-white/85" />
    <span className={cn("absolute left-1/2 top-[56%] w-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 bg-white/30", ["rounded-full", "rotate-45 scale-75", "rounded-t-full"][i % 3])} />
    <span className="absolute inset-x-[30%] bottom-[9%] h-[3.5%] rounded-full bg-white/60" />
  </>
);

const Back = () => (
  <>
    {["16%", "26%", "20%"].map((end, i) => <span key={i} className="absolute left-[14%] h-[3.5%] rounded-full bg-white/40" style={{ right: end, top: `${14 + i * 9}%` }} />)}
    <span className="absolute right-[10%] bottom-[8%] flex h-[24%] w-[58%] items-stretch rounded-[2px] bg-white p-[5%]">
      {BARS.map((w, i) => <span key={i} className={i % 2 ? "bg-white" : "bg-black"} style={{ flexGrow: w }} />)}
    </span>
  </>
);

const Flat = ({ backs }) => (
  <div className="absolute inset-0 bg-[#B98D5E]">
    <div className="absolute inset-x-[13%] inset-y-[9%] grid grid-cols-3 grid-rows-2 gap-x-[8%] gap-y-[7%]">
      {FLAT.map((color, i) => (
        <div key={color} className="relative mx-auto h-full aspect-[5/7] rounded-[3px] shadow-md" style={{ backgroundColor: color, transform: `rotate(${[-2, 1.5, -1, 2, -1.5, 1][i]}deg)` }}>
          {backs ? <Back /> : <Cover i={i} />}
          <Tick i={i} className="-top-1.5 -right-1.5 w-5 h-5" />
        </div>
      ))}
    </div>
  </div>
);

const Bookcase = () => (
  <div className="absolute inset-0 bg-[#6B4A2E]">
    <div className="absolute inset-x-[5%] top-0 bottom-[13%] bg-[#4A3220]" />
    <div className="absolute inset-x-0 bottom-0 h-[13%] bg-[#8A6240] border-t-2 border-[#A87B52]" />
    <div className="absolute inset-x-[7%] bottom-[13%] h-[72%] flex items-end justify-center gap-[0.6%]">
      {SPINES.map(([color, width, height, bands], i) => (
        <div key={i} className="relative rounded-t-[2px]" style={{ backgroundColor: color, flex: `${width} 1 0`, height: `${height / 1.14}%`, boxShadow: "inset -2px 0 3px rgba(0,0,0,.25)" }}>
          {!!bands && <span className="absolute inset-x-0 top-[9%] h-[3%] bg-black/20" />}
          {!!bands && <span className="absolute inset-x-0 bottom-[9%] h-[3%] bg-black/20" />}
          <span className="absolute left-1/2 top-[20%] w-[18%] h-[42%] -translate-x-1/2 rounded-full" style={{ backgroundColor: color === CREAM || color === GOLD ? "rgba(40,30,20,.6)" : "rgba(255,255,255,.8)" }} />
          <Tick i={i * 0.6} className="bottom-[14%] left-1/2 -ml-[7px] w-3.5 h-3.5" />
        </div>
      ))}
    </div>
  </div>
);

const CORNERS = ["top-2.5 left-2.5 border-t-2 border-l-2", "top-2.5 right-2.5 border-t-2 border-r-2", "bottom-2.5 left-2.5 border-b-2 border-l-2", "bottom-2.5 right-2.5 border-b-2 border-r-2"];

export function PhotoWay({ id, className }) {
  return (
    <div aria-hidden="true" dir="ltr" className={cn("relative aspect-[8/5] overflow-hidden rounded-xl select-none", className)}>
      {id === "shelf" ? <Bookcase /> : <Flat backs={id === "backs"} />}
      {CORNERS.map((c) => <span key={c} className={cn("absolute w-5 h-5 border-white/90", c)} />)}
      <span className="photo-scan absolute inset-y-0 w-[14%]" />
    </div>
  );
}

export const Beta = ({ className }) => (
  <span className={cn("inline-block rounded-full bg-marigold/25 px-2 py-0.5 font-inter text-[11px] font-semibold leading-tight text-foreground", className)}>{t("Beta")}</span>
);

export const BetaNote = ({ className }) => (
  <p className={cn("text-sm text-muted-foreground", className)}>
    {rich("Shelf photos are in beta. If something doesn't work, please <0>tell Dewey</0>.", {}, [
      <a href={`https://wa.me/${DEWEY_PHONE.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2" />,
    ])}
  </p>
);

const EACH_MS = 4800; // one round of the animation in index.css

export default function PhotoWays({ className }) {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (picked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = setInterval(() => setAt((n) => (n + 1) % WAYS.length), EACH_MS);
    return () => clearInterval(timer);
  }, [picked]);

  return (
    <div className={className}>
      <PhotoWay key={WAYS[at].id} id={WAYS[at].id} className="animate-in fade-in duration-500" />
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {WAYS.map((w, i) => (
          <button
            key={w.id}
            type="button"
            aria-pressed={i === at}
            onClick={() => { setAt(i); setPicked(true); }}
            className={cn("min-touch flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-xs leading-tight transition-colors", i === at ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {w.title}
            {w.beta && <Beta />}
          </button>
        ))}
      </div>
    </div>
  );
}
