import { useCallback, useState } from "react";

// What each page last loaded, kept while Shelf is open. A page someone comes back to shows
// this at once and refreshes quietly, instead of a spinner.
let store = new Map();
let owner = null;

// Nobody sees what the last person on this browser had loaded.
export function rememberFor(userId) {
  if (owner !== null && owner !== userId) store = new Map();
  owner = userId;
}

export const isRemembered = (key) => store.has(key);

// Loads something for a page that hasn't been opened yet.
export async function warm(key, load) {
  if (store.has(key)) return;
  const mine = store;
  const value = await load();
  if (!mine.has(key)) mine.set(key, value);
}

// useState, except that the value outlives the page.
export function useRemembered(key, initial) {
  const [value, setValue] = useState(() => (store.has(key) ? store.get(key) : initial));
  // A load that finishes after its page is closed still counts, but not for the next person.
  const [mine] = useState(() => store);
  const set = useCallback((next) => {
    const before = mine.has(key) ? mine.get(key) : initial;
    const after = typeof next === "function" ? next(before) : next;
    mine.set(key, after);
    setValue(after);
  }, [key]);
  return [value, set];
}
