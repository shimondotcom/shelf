import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import BookActivation from "../components/BookActivation";

export default function ScanQR() {
  const { qrId } = useParams();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const [book, setBook] = useState(null);
  const [library, setLibrary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    if (!isLoadingAuth) loadBook();
  }, [qrId, isLoadingAuth]);

  const loadBook = async () => {
    // Try qr_code_id first, fallback to id
    let books = await base44.entities.Book.filter({ qr_code_id: qrId });
    if (!books[0]) {
      books = await base44.entities.Book.filter({ id: qrId });
    }
    if (books[0]) {
      setBook(books[0]);
      const libs = await base44.entities.Library.filter({ id: books[0].library_id });
      if (libs[0]) setLibrary(libs[0]);
    }
    setLoading(false);
  };

  if (isLoadingAuth || loading) {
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

  // Not logged in — prompt to sign in
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
        <div className="max-w-sm w-full text-center">
          <div className="text-5xl mb-1">📚</div>
          <p className="font-fraunces text-lg text-primary mb-8">Shelf</p>

          {book.cover_image && (
            <img src={book.cover_image} alt={book.title} className="w-28 mx-auto rounded-lg shadow-md mb-4 object-cover" />
          )}
          <h1 className="font-fraunces text-2xl font-medium mb-1">{book.title}</h1>
          {book.author && <p className="text-muted-foreground text-sm mb-1">by {book.author}</p>}
          {library && <p className="text-xs text-muted-foreground mb-6">from {library.name}</p>}

          <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
            <p className="text-sm font-medium">Sign in to borrow this book</p>
            <p className="text-xs text-muted-foreground">Create a free account to add this book to your shelf and track your borrowing.</p>
            <Button
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Sign In / Create Account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Logged in — show activation flow
  if (activated) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
        <div className="max-w-sm w-full text-center">
          <div className="text-5xl mb-3">🎉</div>
          <h1 className="font-fraunces text-2xl font-medium mb-2">You're all set!</h1>
          <p className="text-muted-foreground text-sm mb-6">"{book.title}" has been added to your shelf.</p>
          <div className="flex flex-col gap-2">
            <Link to="/my-library">
              <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90">Go to My Library</Button>
            </Link>
            <Link to="/">
              <Button variant="ghost" className="w-full text-muted-foreground">Browse more books</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <BookActivation
      book={book}
      library={library}
      user={user}
      onActivated={() => setActivated(true)}
    />
  );
}