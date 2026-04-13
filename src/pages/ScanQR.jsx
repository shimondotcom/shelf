import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import CheckoutModal from "../components/CheckoutModal";

export default function ScanQR() {
  const { qrId } = useParams();
  const navigate = useNavigate();
  const [book, setBook] = useState(null);
  const [library, setLibrary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    loadBook();
  }, [qrId]);

  const loadBook = async () => {
    const books = await base44.entities.Book.filter({ qr_code_id: qrId });
    if (books[0]) {
      setBook(books[0]);
      const libs = await base44.entities.Library.filter({ id: books[0].library_id });
      if (libs[0]) setLibrary(libs[0]);
    }
    setLoading(false);
  };

  const handleUpdated = (updated) => {
    setBook(updated);
    setShowModal(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!book) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col gap-4">
        <div className="text-5xl">🔍</div>
        <h2 className="font-fraunces text-2xl">Book not found</h2>
        <p className="text-muted-foreground text-sm">This QR code doesn't match any book in Shelf.</p>
        <Link to="/"><Button variant="outline">Go Home</Button></Link>
      </div>
    );
  }

  const isAvailable = book.status === "available";
  const isCheckedOut = book.status === "checked_out";

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
      <div className="max-w-sm w-full text-center">
        <div className="text-5xl mb-2">📚</div>
        <p className="text-muted-foreground text-sm mb-8 font-fraunces">Shelf</p>

        {book.cover_image && (
          <img src={book.cover_image} alt={book.title} className="w-28 mx-auto rounded-lg shadow-md mb-4 object-cover" />
        )}

        <h1 className="font-fraunces text-2xl font-medium mb-1">{book.title}</h1>
        {book.author && <p className="text-muted-foreground mb-1">by {book.author}</p>}
        {library && <p className="text-xs text-muted-foreground mb-4">from {library.name}</p>}

        <div className={`inline-block text-xs font-medium px-3 py-1.5 rounded-full mb-6 ${
          isAvailable ? "bg-green-100 text-green-700" :
          isCheckedOut ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
        }`}>
          {isAvailable ? "Available" : isCheckedOut ? "Checked Out" : "Pending Approval"}
        </div>

        {isAvailable && (
          <div className="space-y-3">
            <Button
              onClick={() => setShowModal(true)}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Check Out This Book
            </Button>
          </div>
        )}

        {isCheckedOut && (
          <div className="space-y-3">
            <Button
              onClick={() => setShowModal(true)}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Return This Book
            </Button>
            {book.due_date && (
              <p className="text-xs text-muted-foreground">Due: {new Date(book.due_date).toLocaleDateString()}</p>
            )}
          </div>
        )}

        <Link to={`/library/${book.library_id}`}>
          <Button variant="ghost" size="sm" className="mt-4 text-muted-foreground">View full shelf</Button>
        </Link>
      </div>

      {showModal && (
        <CheckoutModal
          book={book}
          isOwner={false}
          onUpdated={handleUpdated}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}