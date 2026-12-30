import { cn } from "@/lib/utils";

// A heading on the Lending page. `total` is how many books are listed under it, in plain grey.
// `needsYou` is how many of those the number on the Lending tab counts, in the same circle as
// there, so the circles on the page always add up to it. `label` is read aloud for the circle.
export default function LendingHeading({ children, total = 0, needsYou = 0, urgent, label }) {
  return (
    <h2 className="flex items-center gap-2 font-fraunces text-xl font-medium">
      {children}
      {total > 0 && <span className="font-sans text-base font-normal text-muted-foreground">{total}</span>}
      {needsYou > 0 && (
        <span
          role={label ? "img" : undefined}
          aria-label={label}
          title={label}
          className={cn("min-w-[20px] h-5 px-1.5 rounded-full font-sans text-[11px] font-bold leading-5 text-center", urgent ? "bg-clay text-white" : "bg-primary text-primary-foreground")}
        >
          {needsYou}
        </span>
      )}
    </h2>
  );
}
