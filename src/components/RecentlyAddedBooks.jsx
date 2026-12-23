import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import { t } from "@/i18n";

const statusDot = {
  available: "bg-green-400",
  checked_out: "bg-amber-400",
  pending: "bg-blue-400",
};

const statusLabel = {
  available: t("Available"),
  checked_out: t("Borrowed"),
  pending: t("Pending"),
};

export default function RecentlyAddedBooks() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.entities.Book.list("-created_date", 6).then((data) => {
      setBooks(data);
      setLoading(false);
    });
  }, []);

  if (loading || books.length === 0) return null;

  return (
    <div className="max-w-5xl mx-auto px-4 pb-16">
      <h2 className="font-fraunces text-xl font-medium text-foreground mb-5">
        {t("Recently added to the network")}
      </h2>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
        {books.map((book) => (
          <Link key={book.id} to={`/book/${book.id}`} className="group">
            <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-accent shadow-sm group-hover:shadow-md transition-shadow">
              {book.cover_image ? (
                <img
                  src={book.cover_image}
                  alt={book.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-2xl">📖</div>
              )}
              {/* Status dot */}
              <div className={`absolute top-1.5 end-1.5 w-2 h-2 rounded-full border border-white shadow-sm ${statusDot[book.status] || "bg-muted"}`} />
            </div>
            <div className="mt-1.5">
              <p className="text-xs font-medium leading-tight line-clamp-2 text-foreground"><bdi>{book.title}</bdi></p>
              {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5"><bdi>{book.author}</bdi></p>}
              <p className={`text-xs mt-0.5 font-medium ${book.status === "available" ? "text-green-600" : "text-muted-foreground"}`}>
                {statusLabel[book.status] || book.status}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}