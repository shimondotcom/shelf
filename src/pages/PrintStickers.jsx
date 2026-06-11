import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Printer, ArrowLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";

export default function PrintStickers() {
  const { user } = useAuth();
  const [library, setLibrary] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.email) loadData();
  }, [user]);

  const loadData = async () => {
    const libs = await base44.entities.Library.filter({ owner_email: user.email });
    if (libs[0]) {
      setLibrary(libs[0]);
      const bks = await base44.entities.Book.filter({ library_id: libs[0].id });
      setBooks(bks);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Nav — hidden on print */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50 print:hidden">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/my-library">
              <Button variant="ghost" size="sm" className="gap-1">
                <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">My Library</span>
              </Button>
            </Link>
            <Button onClick={() => window.print()} className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
              <Printer className="w-4 h-4" /> <span className="hidden sm:inline">Print </span>Stickers
            </Button>
          </div>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 py-8 print:p-0">
        {/* Instructions — hidden on print */}
        <div className="mb-8 print:hidden">
          <h1 className="font-fraunces text-3xl font-medium mb-2">Print Stickers</h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Print these QR code stickers and place one inside the front cover of each book.
            When anyone scans the code, they'll see the book's page on Shelf and can check it out.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Tip: Print on standard Avery sticker sheets (2"×2") for best results.
          </p>
        </div>

        {books.length === 0 ? (
          <div className="text-center py-16 print:hidden">
            <p className="text-muted-foreground">No books in your library yet.</p>
            <Link to="/my-library" className="mt-4 inline-block">
              <Button variant="outline" className="gap-2 mt-4">Add books first</Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 print:grid-cols-4 print:gap-2">
            {books.map((book) => {
              const qrId = book.qr_code_id || book.id;
              const qrUrl = `${window.location.origin}/scan/${qrId}`;
              const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrUrl)}`;
              return (
                <div
                  key={book.id}
                  className="border-2 border-dashed border-border rounded-xl p-3 flex flex-col items-center text-center print:border-gray-300 print:rounded-none print:p-2"
                  style={{ breakInside: "avoid" }}
                >
                  <img
                    src={qrImageUrl}
                    alt="QR"
                    className="w-24 h-24 mb-2 print:w-20 print:h-20"
                  />
                  <p className="text-xs font-medium leading-tight line-clamp-2 mb-0.5">{book.title}</p>
                  {book.author && <p className="text-xs text-muted-foreground line-clamp-1">{book.author}</p>}
                  <p className="text-xs text-primary mt-1 font-fraunces">📚 Shelf</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <style>{`
        @media print {
          body { background: white; }
          nav { display: none !important; }
        }
      `}</style>
    </div>
  );
}