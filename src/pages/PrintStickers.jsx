import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer, ArrowLeft, Plus, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";

const COUNTS = [4, 8, 12, 20];

function generateStickerId() {
  return "sticker_" + Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
}

function buildStickerHtml(stickerUrl) {
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=6&data=${encodeURIComponent(stickerUrl)}`;
  return `
    <div style="width:180px;border:1.5px solid #ccc;border-radius:10px;overflow:hidden;display:inline-block;vertical-align:top;background:white;margin:10px;page-break-inside:avoid;">
      <div style="background-color:#6b3a1f;padding:7px 10px;text-align:center;">
        <span style="color:white;font-weight:700;font-size:14px;font-family:Georgia,serif;">📚 Shelf</span>
      </div>
      <div style="padding:12px;text-align:center;">
        <img src="${qrImageUrl}" width="140" height="140" style="display:block;margin:0 auto;" />
      </div>
      <div style="padding:0 10px 10px;text-align:center;">
        <p style="font-size:10px;color:#999;margin:0;letter-spacing:0.5px;">SCAN TO BORROW</p>
      </div>
    </div>
  `;
}

export default function PrintStickers() {
  const { user, isLoadingAuth } = useAuth();
  const [count, setCount] = useState(8);

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-4">
        <div className="text-5xl">🔒</div>
        <h2 className="font-fraunces text-2xl">Sign in required</h2>
        <Button onClick={() => base44.auth.redirectToLogin(window.location.href)} className="bg-primary text-primary-foreground">
          Sign In
        </Button>
      </div>
    );
  }

  // Generate stable sticker IDs for this session (recreated on count change)
  const stickerIds = Array.from({ length: count }, generateStickerId);

  const handlePrint = () => {
    const ids = Array.from({ length: count }, generateStickerId);
    const stickersHtml = ids
      .map((id) => buildStickerHtml(`${window.location.origin}/scan/${id}`))
      .join("");

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Shelf Stickers</title>
          <style>
            body { margin: 20px; background: white; font-family: Arial, sans-serif; }
            @media print {
              * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
              body { margin: 10mm; }
            }
          </style>
        </head>
        <body>
          <div style="display:flex;flex-wrap:wrap;justify-content:flex-start;">
            ${stickersHtml}
          </div>
          <script>
            window.onload = function() { setTimeout(function() { window.print(); }, 800); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Preview stickers (just use unique keys, QR preview uses a sample URL)
  const previewStickers = Array.from({ length: count }, (_, i) => i);

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" className="gap-1">
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Dashboard</span>
              </Button>
            </Link>
            <Button onClick={handlePrint} className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
              <Printer className="w-4 h-4" /> Print {count} Stickers
            </Button>
          </div>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-4 py-10">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-fraunces text-3xl font-medium mb-2">Print Stickers</h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Print a batch of QR stickers and place one inside the front cover of each book.
            When you (or anyone) scans a sticker, you'll be prompted to register which book it belongs to.
          </p>
        </div>

        {/* How it works */}
        <div className="bg-accent/50 border border-border rounded-2xl p-5 mb-8 space-y-3">
          <p className="text-sm font-medium text-foreground">How it works</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm text-muted-foreground">
            {[
              { icon: "🖨️", label: "1. Print stickers", desc: "Choose how many you need and print." },
              { icon: "📖", label: "2. Place in a book", desc: "Stick one inside the front cover of any book." },
              { icon: "📱", label: "3. Scan to register", desc: "Scan the sticker with your phone to link it to that book via ISBN." },
            ].map((s) => (
              <div key={s.label} className="flex flex-col items-center text-center gap-1">
                <span className="text-2xl">{s.icon}</span>
                <p className="font-medium text-foreground text-xs">{s.label}</p>
                <p className="text-xs">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Count selector */}
        <div className="flex items-center gap-4 mb-8">
          <p className="text-sm font-medium">How many stickers?</p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => setCount((c) => Math.max(1, c - 1))}
            >
              <Minus className="w-3 h-3" />
            </Button>
            <span className="w-8 text-center font-medium text-sm">{count}</span>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => setCount((c) => Math.min(40, c + 1))}
            >
              <Plus className="w-3 h-3" />
            </Button>
          </div>
          <div className="flex gap-1.5">
            {COUNTS.map((n) => (
              <button
                key={n}
                onClick={() => setCount(n)}
                className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                  count === n
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:border-primary/50"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Preview grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {previewStickers.map((i) => (
            <div key={i} className="border border-border rounded-2xl overflow-hidden flex flex-col items-center text-center shadow-sm bg-card">
              <div className="w-full bg-primary py-2 px-3 flex items-center justify-center gap-1.5">
                <span className="text-base leading-none">📚</span>
                <span className="font-fraunces text-sm font-semibold text-primary-foreground tracking-wide">Shelf</span>
              </div>
              <div className="p-3 pb-2 flex items-center justify-center">
                {/* Static QR placeholder — actual unique QR generated at print time */}
                <div className="w-24 h-24 bg-muted rounded-lg flex items-center justify-center">
                  <div className="grid grid-cols-3 gap-1 p-2 w-full h-full">
                    {Array.from({ length: 9 }).map((_, j) => (
                      <div key={j} className={`rounded-sm ${j % 2 === 0 ? "bg-foreground/80" : "bg-transparent"}`} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="px-3 pb-3">
                <p className="text-[9px] text-muted-foreground opacity-60 tracking-wide uppercase">scan to borrow</p>
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-muted-foreground mt-6 text-center">
          Each sticker gets a unique QR code generated at print time. The preview above is illustrative.
        </p>
      </div>
    </div>
  );
}