import { useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export const MIDDLE = 0.44; // of the height
const HEIGHTS = { middle: `${MIDDLE * 100}%`, full: "calc(100% - 68px)" }; // full leaves the search box

// The list over the map on a phone: `at` is "low" (just its top, so the map has the screen), "middle"
// or "full". Pulled up and down by its top, which a tap or the keyboard opens and closes too.
export default function MapSheet({ at, onMove, low, top, children }) {
  const el = useRef(null);
  const drag = useRef(null);
  const [pulled, setPulled] = useState(null); // its height while a finger is on it

  const start = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, height: el.current.offsetHeight, moved: false };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const up = d.y - e.clientY;
    if (Math.abs(up) > 6) d.moved = true;
    if (d.moved) setPulled(Math.max(low, Math.min(d.height + up, el.current.parentElement.clientHeight - 68)));
  };
  const end = (e) => {
    const d = drag.current;
    drag.current = null;
    setPulled(null);
    if (!d?.moved || e.type === "pointercancel") return;
    const room = el.current.parentElement.clientHeight;
    const up = d.y - e.clientY;
    const stops = [["low", low], ["middle", room * MIDDLE], ["full", room - 68]];
    // A short pull is enough: it goes on to the next stop that way.
    const next = stops.filter(([, h]) => (up > 0 ? h > d.height + 1 : h < d.height - 1));
    const goal = d.height + up;
    onMove((next.sort((a, b) => Math.abs(a[1] - goal) - Math.abs(b[1] - goal))[0] || [at])[0]);
    drag.current = { done: true };
  };
  const click = () => {
    if (drag.current?.done) { drag.current = null; return; } // the end of a pull
    onMove(at === "low" ? "middle" : "low");
  };

  return (
    <section
      ref={el}
      style={{ height: pulled ?? (HEIGHTS[at] || low) }}
      className={cn("absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-clip rounded-t-2xl bg-background border-t border-border shadow-[0_-4px_16px_rgb(0_0_0/0.14)]", pulled === null && "transition-[height] duration-300 motion-reduce:transition-none")}
    >
      <button
        type="button" aria-expanded={at !== "low"}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onClick={click}
        style={{ minHeight: low }}
        className="relative shrink-0 w-full touch-none select-none px-4 pt-3 pb-1 flex items-center gap-3 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span aria-hidden="true" className="absolute top-1.5 left-1/2 -translate-x-1/2 w-9 h-1 rounded-full bg-muted-foreground/40" />
        <span className="flex-1 min-w-0">{top}</span>
        <ChevronUp aria-hidden="true" className={cn("w-5 h-5 shrink-0 text-muted-foreground transition-transform", at !== "low" && "rotate-180")} />
      </button>
      {/* Low, it's only the top: nothing under it can be reached with the keyboard. */}
      <div className={cn("flex-1 min-h-0 flex flex-col border-t border-border", at === "low" && pulled === null && "invisible")}>{children}</div>
    </section>
  );
}
