import { api } from "@/api/client";
import { t } from "@/i18n";

// Deletes a book after asking, naming anyone who waits to borrow it. False when they said no.
export async function deleteBook(book, confirm) {
  const ask = async (body) => (await api.functions.invoke("deleteBook", { book_id: book.id, ...body })).data;
  let { waiting } = await ask({ check: true });
  for (;;) {
    const names = [...new Set(waiting.map((r) => (r.name === "A member" ? t("A member") : r.name)))].join(", ");
    const ok = await confirm({
      title: t("Delete book?"),
      description: [
        t("\"{title}\" will be permanently removed from your library.", { title: book.title }),
        names && t("Waiting to borrow it: {names}. If you delete it, we'll let them know they can't.", { names }),
      ].filter(Boolean).join(" "),
      confirmText: t("Delete"),
    });
    if (!ok) return false;
    const answer = await ask({ requests: waiting.map((r) => r.id) });
    if (answer.deleted) return true;
    ({ waiting } = answer); // someone asked for it just now
  }
}
