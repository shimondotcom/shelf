import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";

const statusDot = { available: "bg-green-400", checked_out: "bg-amber-400" };
const statusLabel = { available: "Available", checked_out: "Borrowed" };

export default function FriendsFeed() {
  const { user } = useAuth();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [friendCount, setFriendCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  const load = async () => {
    setLoading(true);
    try {
      // Get accepted connections
      const allConns = await base44.entities.Connection.list("-created_date", 200);
      const userLower = user.email.toLowerCase();
      const accepted = allConns.filter(
        (c) => c.status === "accepted" &&
          (c.requester_email.toLowerCase() === userLower || c.recipient_email.toLowerCase() === userLower)
      );
      setFriendCount(accepted.length);

      if (accepted.length === 0) {
        setLoading(false);
        return;
      }

      const friendEmails = accepted.map((c) =>
        c.requester_email.toLowerCase() === userLower ? c.recipient_email.toLowerCase() : c.requester_email.toLowerCase()
      );

      // Now that RLS allows it, just list — the server returns friend libraries automatically
      const allLibs = await base44.entities.Library.list("-created_date", 200);
      const friendLibs = allLibs.filter((lib) => friendEmails.includes(lib.owner_email.toLowerCase()));

      if (friendLibs.length === 0) {
        setLoading(false);
        return;
      }

      const libIds = friendLibs.map((l) => l.id);

      const allBooks = await base44.entities.Book.list("-created_date", 200);
      const friendBooks = allBooks
        .filter((b) => libIds.includes(b.library_id))
        .map((b) => ({
          ...b,
          ownerName: friendLibs.find((l) => l.id === b.library_id)?.owner_name || "A friend",
          libraryName: friendLibs.find((l) => l.id === b.library_id)?.name || "",
        }));

      setBooks(friendBooks);
    } catch (e) {
      console.error("Failed to load friends feed", e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (friendCount === 0) {
    return (
      <div className="text-center py-16 border border-dashed border-border rounded-2xl">
        <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        <h3 className="font-fraunces text-lg font-medium mb-1">No friends connected yet</h3>
        <p className="text-muted-foreground text-sm mb-5 max-w-xs mx-auto">
          Add friends to see what books they have available to borrow.
        </p>
        <Link to="/friends">
          <Button className="bg-primary text-primary-foreground hover:bg-primary/90">Add Friends</Button>
        </Link>
      </div>
    );
  }

  if (books.length === 0) {
    return (
      <div className="text-center py-16 border border-dashed border-border rounded-2xl">
        <div className="text-4xl mb-3">📭</div>
        <h3 className="font-fraunces text-lg font-medium mb-1">Your friends haven't added books yet</h3>
        <p className="text-muted-foreground text-sm">Check back soon — or invite more friends!</p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-xs text-muted-foreground mb-4">{books.length} book{books.length !== 1 ? "s" : ""} from {friendCount} friend{friendCount !== 1 ? "s" : ""}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {books.map((book) => (
          <Link key={book.id} to={`/book/${book.id}`} className="group">
            <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-accent shadow-sm group-hover:shadow-md transition-shadow">
              {book.cover_image ? (
                <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
              )}
              <div className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm ${statusDot[book.status] || "bg-muted"}`} />
            </div>
            <div className="mt-2">
              <p className="text-sm font-medium leading-tight line-clamp-2">{book.title}</p>
              {book.author && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{book.author}</p>}
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{book.ownerName}'s shelf</p>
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