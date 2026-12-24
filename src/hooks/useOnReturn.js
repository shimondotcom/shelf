import { useEffect, useRef } from "react";

// Runs the callback when someone comes back to this tab, to refresh what's on the page.
// Refresh quietly: swapping the page for a spinner here looks like a flash.
export function useOnReturn(callback) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => {
    const onChange = () => { if (!document.hidden) latest.current(); };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
}
