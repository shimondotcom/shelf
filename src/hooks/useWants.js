import { useEffect, useMemo, useRef } from "react";
import { api } from "@/api/client";
import { useToast } from "@/components/ui/use-toast";
import { useRemembered } from "@/lib/remembered";
import { getWants } from "@/lib/preload";
import { sortWants } from "@/lib/wants";
import { t } from "@/i18n";

// The "Want to read" list next to a list of books: which of them have the star, what's on the
// list that none of them is, and changing it. The star changes at once and is saved behind it.
export function useWants(books) {
  const [wishes, setWishes] = useRemembered("wants", []);
  const { toast } = useToast();
  const latest = useRef(0); // only the answer to the last tap counts

  const load = async () => {
    const turn = ++latest.current;
    try {
      const list = await getWants({ fresh: true });
      if (turn === latest.current) setWishes(list);
    } catch (e) {
      console.error("Failed to load the books you want to read", e);
    }
  };
  useEffect(() => { load(); }, []);

  const { ids, missing } = useMemo(() => sortWants(wishes, books), [wishes, books]);

  const save = async (body, next, done) => {
    const turn = ++latest.current;
    setWishes(next);
    try {
      const { data } = await api.functions.invoke("wantToRead", body);
      if (turn === latest.current) setWishes(data.wishes);
      if (done) toast({ description: done });
    } catch (e) {
      console.error("Failed to save a book you want to read", e);
      toast({ description: t("Something went wrong. Please try again."), variant: "destructive" });
      load();
    }
  };

  return {
    has: (book) => ids.has(book.id),
    count: ids.size + missing.length,
    missing,
    reload: load,
    toggle: (book) => {
      if (!ids.has(book.id)) {
        return save({ book_id: book.id, want: true }, (list) => [{ id: `new-${book.id}`, book_id: book.id, title: book.title, author: book.author || "" }, ...list],
          book.status === "checked_out" && t("We'll tell you when {title} is back.", { title: book.title }));
      }
      return save({ book_id: book.id, want: false }, (list) => list.filter((w) => !sortWants([w], [book]).ids.size));
    },
    drop: (wish) => save(wish.id.startsWith("new-") ? { book_id: wish.book_id, want: false } : { id: wish.id, want: false }, (list) => list.filter((w) => w.id !== wish.id)),
  };
}
