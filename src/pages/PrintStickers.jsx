import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Printer, ArrowLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";

export default function PrintStickers() {
  const { user, isLoadingAuth } = useAuth();
  const [library, setLibrary] = useState(null);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (user?.email) {
      loadData();
    } else {
      base44.auth.redirectToLogin(window.location.href);
    }
  }, [user, isLoadingAuth]);

  const loadData = async () => {
    const libs = await base44.entities.Library.filter({ owner_email: user.email });
    if (libs[0]) {
      setLibrary(libs[0]);
      const bks = await base44.entities.Book.filter({ library_id: libs[0].id });
      setBooks(bks);
    }
    setLoading(false);
  };



  const handlePrint = () => {
    const stickersHtml = books.map((book) => {
      const qrId = book.qr_code_id || book.id;
      const qrUrl = `${window.location.origin}/scan/${qrId}`;
      const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(qrUrl)}`;
      return `
        <div style="width:160px;border:1px solid #ccc;border-radius:8px;overflow:hidden;display:inline-block;vertical-align:top;background:white;margin:8px;page-break-inside:avoid;">
          <div style="background-color:#6b3a1f;padding:6px 10px;text-align:center;">
            <span style="color:white;font-weight:600;font-size:13px;font-family:Georgia,serif;">📚 Shelf</span>
          </div>
          <div style="padding:10px;text-align:center;">
            <img src="${qrImageUrl}" width="120" height="120" style="display:block;margin:0 auto;" />
          </div>
          <div style="padding:0 10px 10px;text-align:center;">
            <p style="font-size:11px;font-weight:600;margin:0 0 2px;line-height:1.3;">${book.title}</p>
            ${book.author ? `<p style="font-size:10px;color:#666;margin:0 0 4px;">${book.author}</p>` : ""}
            <p style="font-size:9px;color:#999;margin:0;">scan to borrow</p>
          </div>
        </div>
      `;
    }).join("");

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Shelf Stickers</title>
          <style>
            body { margin: 20px; background: white; font-family: Arial, sans-serif; }
            @media print { * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }
          </style>
        </head>
        <body>
          <div style="display:flex;flex-wrap:wrap;">
            ${stickersHtml}
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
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
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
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
            <Button onClick={handlePrint} className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
              <Printer className="w-4 h-4" /> Print Stickers
            </Button>
          </div>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="font-fraunces text-3xl font-medium mb-2">Print Stickers</h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Print these QR code stickers and place one inside the front cover of each book.
            When anyone scans the code, they'll see the book's page on Shelf and can check it out.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Tip: Print on standard Avery sticker sheets (2"×2") for best results.
          </p>
        </div>

        {!library ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground mb-2">No library found for your account.</p>
            <p className="text-xs text-muted-foreground mb-4">Signed in as: {user?.email}</p>
            <Link to="/dashboard">
              <Button variant="outline" className="gap-2">Go to Dashboard</Button>
            </Link>
          </div>
        ) : books.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground">No books in your library yet.</p>
            <Link to="/dashboard" className="mt-4 inline-block">
              <Button variant="outline" className="gap-2 mt-4">Add books first</Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
            {books.map((book) => {
              const qrId = book.qr_code_id || book.id;
              const qrUrl = `${window.location.origin}/scan/${qrId}`;
              const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${encodeURIComponent(qrUrl)}`;
              return (
                <div key={book.id} className="border border-border rounded-2xl overflow-hidden flex flex-col items-center text-center shadow-sm">
                  <div className="w-full bg-primary py-2 px-3 flex items-center justify-center gap-1.5">
                    <span className="text-base leading-none">📚</span>
                    <span className="font-fraunces text-sm font-semibold text-primary-foreground tracking-wide">Shelf</span>
                  </div>
                  <div className="p-3 pb-2">
                    <img src={qrImageUrl} alt="QR Code" className="w-24 h-24" />
                  </div>
                  <div className="px-3 pb-3 flex flex-col items-center gap-0.5">
                    <p className="text-xs font-semibold leading-tight line-clamp-2 text-foreground">{book.title}</p>
                    {book.author && <p className="text-[10px] text-muted-foreground line-clamp-1">{book.author}</p>}
                    <p className="text-[9px] text-muted-foreground mt-1 opacity-60">scan to borrow</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}