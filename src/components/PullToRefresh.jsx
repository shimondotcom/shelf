import { useRef, useState } from "react";
import { Loader2, ArrowDown } from "lucide-react";

const THRESHOLD = 70; // px to pull before a refresh triggers
const MAX_PULL = 110; // px cap on the visual stretch

/**
 * Touch pull-to-refresh wrapper for mobile. On desktop (no touch pull at the
 * very top of the scroll) it's a transparent passthrough. Calls onRefresh()
 * (may be async) when the user pulls past the threshold and releases.
 */
export default function PullToRefresh({ onRefresh, children }) {
  const startY = useRef(null);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e) => {
    // Only engage when the page is scrolled to the very top.
    if (window.scrollY > 0 || refreshing) {
      startY.current = null;
      return;
    }
    startY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (startY.current === null) return;
    const delta = e.touches[0].clientY - startY.current;
    if (delta > 0) {
      // Dampen the pull for a natural rubber-band feel.
      setPull(Math.min(delta * 0.5, MAX_PULL));
    }
  };

  const handleTouchEnd = async () => {
    if (startY.current === null) return;
    const shouldRefresh = pull >= THRESHOLD;
    startY.current = null;
    if (shouldRefresh) {
      setRefreshing(true);
      setPull(THRESHOLD);
      try {
        await onRefresh?.();
      } finally {
        setRefreshing(false);
        setPull(0);
      }
    } else {
      setPull(0);
    }
  };

  const ready = pull >= THRESHOLD;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="flex items-center justify-center overflow-hidden text-muted-foreground transition-[height] duration-150"
        style={{ height: pull }}
      >
        {(pull > 0 || refreshing) && (
          refreshing ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ArrowDown
              className={`w-5 h-5 transition-transform ${ready ? "rotate-180 text-primary" : ""}`}
            />
          )
        )}
      </div>
      <div
        // Only while pulling: a transform, even of 0, would trap the full-screen
        // dialogs opened inside this wrapper.
        style={pull > 0 && !refreshing ? { transform: `translateY(${pull * 0.3}px)` } : undefined}
        className="transition-transform"
      >
        {children}
      </div>
    </div>
  );
}