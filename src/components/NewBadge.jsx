import { t } from "@/i18n";

// A book counts as new for 7 days after it was added, on Browse, a group's page and your own shelf.
export const isNewBook = (book) => !!book.created_date && Date.now() - new Date(book.created_date).getTime() <= 7 * 24 * 60 * 60 * 1000;

// "New", in the corner of a cover. Its parent needs to be `relative`.
export default function NewBadge({ book }) {
  if (!isNewBook(book)) return null;
  return (
    <span className="absolute top-1.5 start-1.5 bg-primary text-primary-foreground text-[10px] font-semibold px-1.5 py-0.5 rounded-full shadow-sm">
      {t("New")}
    </span>
  );
}
