import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const STEP = 48;

// A grid of books that draws the first rows at once and the rest while scrolling, so a long
// list doesn't hold up the page.
export default function BookGrid({ books, children, className }) {
  const [count, setCount] = useState(STEP);
  const end = useRef(null);
  const more = books.length > count;

  useEffect(() => {
    if (!more) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setCount((n) => n + STEP); },
      { rootMargin: "1200px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [more, count]);

  return (
    <>
      <div className={cn("grid grid-cols-2 sm:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]", className)}>
        {books.slice(0, count).map(children)}
      </div>
      {more && <div ref={end} aria-hidden="true" />}
    </>
  );
}
