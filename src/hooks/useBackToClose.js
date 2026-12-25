import { useEffect, useRef } from "react";

// Makes the browser's Back button close a full-screen window (like the barcode scanner)
// instead of leaving the page. While it is open it has its own step in the browser's
// history, on the same address, listing every window open at that point. So with one
// window on top of another, Back closes only the top one.
const openWindows = [];

export function useBackToClose(onClose) {
  const latest = useRef(onClose);
  latest.current = onClose;

  useEffect(() => {
    const id = crypto.randomUUID();
    const isOpenHere = () => !!window.history.state?.openWindows?.includes(id);
    openWindows.push(id);
    window.history.pushState({ ...window.history.state, openWindows: [...openWindows] }, "");

    const onPopState = () => { if (!isOpenHere()) latest.current(); };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      openWindows.splice(openWindows.indexOf(id), 1);
      // Closed some other way (X, or done): take back its step, so Back isn't a dead press.
      if (isOpenHere()) window.history.back();
    };
  }, []);
}
