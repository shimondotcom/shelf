import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

// Shelf mark: four book spines leaning on a shelf. Pure SVG so it is crisp
// everywhere and inherits the theme colours.
export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("w-8 h-8", className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <rect x="7" y="8" width="4" height="15" rx="1" fill="hsl(var(--marigold))" />
      <rect x="12" y="6" width="4" height="17" rx="1" fill="hsl(40 60% 97%)" />
      <rect x="17" y="9" width="4" height="14" rx="1" fill="hsl(var(--clay))" />
      <rect x="21.2" y="8.4" width="4" height="15" rx="1" fill="hsl(40 60% 97% / 0.75)" transform="rotate(14 23.2 23)" />
      <rect x="5.5" y="23" width="21" height="2.2" rx="1.1" fill="hsl(40 60% 97%)" />
    </svg>
  );
}

export default function Logo({ to = "/", className, markClassName, textClassName }) {
  return (
    <Link to={to} className={cn("inline-flex items-center gap-2 shrink-0", className)} aria-label="Shelf home">
      <LogoMark className={markClassName} />
      <span className={cn("font-fraunces text-[22px] font-semibold tracking-tight text-foreground", textClassName)}>
        Shelf
      </span>
    </Link>
  );
}
