import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Calendar, User as UserIcon, MapPin } from "lucide-react";

export default function BorrowedBooksList() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("getBorrowedBooks", {});
      setBooks(res?.data?.books || []);
    } catch (e) {
      console.error("Failed to load borrowed books", e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (books.length === 0) {
    return (
      <div className="text-center py-16 border border-dashed border-border rounded-2xl">
        <div className="text-4xl mb-3">📚</div>
        <h3 className="font-fraunces text-lg mb-1">No borrowed books</h3>
        <p className="text-muted-foreground text-sm max-w-sm mx-auto">
          Books you borrow from friends' shelves will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {books.map((book) => {
        const overdue = book.due_date && new Date(book.due_date) < new Date(new Date().toDateString());
        return (
          <div key={book.id} className="flex gap-3 p-4 bg-card border border-border rounded-xl">
            {book.cover_image ? (
              <img src={book.cover_image} alt={book.title} className="w-14 h-20 rounded object-cover shrink-0" />
            ) : (
              <div className="w-14 h-20 bg-accent rounded flex items-center justify-center text-2xl shrink-0">📖</div>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm leading-snug line-clamp-2">{book.title}</p>
              {book.author && <p className="text-xs text-muted-foreground mb-2">{book.author}</p>}
              <div className="space-y-1 text-xs text-muted-foreground">
                {book.owner_name && (
                  <div className="flex items-center gap-1.5">
                    <UserIcon className="w-3 h-3" /> From {book.owner_name}
                  </div>
                )}
                {book.library_name && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3" /> {book.library_name}
                  </div>
                )}
                {book.due_date && (
                  <div className={`flex items-center gap-1.5 ${overdue ? "text-destructive font-medium" : ""}`}>
                    <Calendar className="w-3 h-3" /> Due {new Date(book.due_date).toLocaleDateString()}
                    {overdue && " (overdue)"}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}