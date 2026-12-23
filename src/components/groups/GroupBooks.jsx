import { useState } from "react";
import CheckoutModal from "@/components/CheckoutModal";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const statusLabel = { available: t("Available"), checked_out: t("On loan") };

// Books group members have shared with this group. Any member can request one.
export default function GroupBooks({ books, myEmail, groupId, onBorrowed }) {
  const [borrowBook, setBorrowBook] = useState(null);

  if (books.length === 0) {
    return (
      <div className="text-center py-14 border border-dashed border-border rounded-2xl">
        <div className="text-4xl mb-3">📚</div>
        <h3 className="font-fraunces text-lg font-medium mb-1">{t("No books shared with this group yet")}</h3>
        <p className="text-muted-foreground text-sm max-w-xs mx-auto">
          {t("Books members own appear here automatically as soon as they join — nothing to set up book by book.")}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {books.map((book) => {
          const isMine = (book.owner_email || "").toLowerCase() === (myEmail || "").toLowerCase();
          return (
            <div key={book.id} className="flex flex-col">
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm">
                {book.cover_image ? (
                  <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
                )}
                <div
                  className={`absolute top-1.5 end-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm ${
                    book.status === "available" ? "bg-green-400" : "bg-amber-400"
                  }`}
                />
              </div>

              <div className="mt-2 flex-1">
                <p className="text-sm font-medium leading-tight line-clamp-2"><bdi>{book.title}</bdi></p>
                {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  {isMine ? t("Your book") : t("{ownerName}'s shelf", { ownerName: book.owner_name || t("A member") })}
                </p>
              </div>

              {isMine ? (
                <p className="text-xs mt-2 font-medium text-muted-foreground text-center py-1.5">{t("Shared by you")}</p>
              ) : book.status === "available" ? (
                <Button
                  size="sm"
                  className="mt-2 w-full bg-primary text-primary-foreground hover:bg-primary/90 text-xs h-8"
                  onClick={() => setBorrowBook(book)}
                >
                  {t("Request")}
                </Button>
              ) : (
                <p className="text-xs mt-2 font-medium text-muted-foreground text-center py-1.5">
                  {statusLabel[book.status] || book.status}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {borrowBook && (
        <CheckoutModal
          book={borrowBook}
          isOwner={false}
          groupId={groupId}
          onUpdated={() => { onBorrowed?.(); setBorrowBook(null); }}
          onClose={() => setBorrowBook(null)}
        />
      )}
    </>
  );
}