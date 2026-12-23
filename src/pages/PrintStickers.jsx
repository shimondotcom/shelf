import { useState } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Link } from "react-router-dom";
import { Printer, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/api/client";
import LanguageToggle from "@/components/LanguageToggle";
import { dir, rich, t, tn } from "@/i18n";

function generateStickerId() {
  return "sticker_" + Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
}

// Avery 5160: 30 labels per sheet, 3 columns x 10 rows
// Each label: 2.625" x 1" — rendered at 96dpi ≈ 252px x 96px
function buildPrintHtml(count) {
  const stickers = Array.from({ length: count }, () => {
    const id = generateStickerId();
    const url = `${window.location.origin}/scan/${id}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=100x100&margin=2&data=${encodeURIComponent(url)}`;
    return `
      <div class="label">
        <div class="label-header">
          <span class="label-icon">📚</span>
          <span class="label-title">Shelf</span>
        </div>
        <div class="label-body">
          <img src="${qrUrl}" class="label-qr" />
          <div class="label-text">
            <div class="label-scan">${t("SCAN TO BORROW")}</div>
            <div class="label-sub">${t("shelf community library")}</div>
          </div>
        </div>
      </div>
    `;
  }).join("");

  return `<!DOCTYPE html>
<html dir="${dir}">
<head>
  <title>${t("Shelf Stickers — Avery 5160")}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Arial, sans-serif;
      background: white;
      margin: 0;
      padding: 0.5in 0.19in;
    }
    .page {
      display: grid;
      grid-template-columns: repeat(3, 2.625in);
      grid-auto-rows: 1in;
      column-gap: 0.125in;
      row-gap: 0;
    }
    .label {
      width: 2.625in;
      height: 1in;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      border: 0.5px dashed #ccc;
      border-radius: 4px;
    }
    .label-header {
      background: #6b3a1f;
      padding: 2px 6px;
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .label-icon { font-size: 10px; line-height: 1; }
    .label-title {
      color: white;
      font-weight: 700;
      font-size: 10px;
      font-family: Georgia, serif;
      letter-spacing: 0.5px;
    }
    .label-body {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 3px 6px;
    }
    .label-qr {
      width: 52px;
      height: 52px;
      flex-shrink: 0;
    }
    .label-text {
      flex: 1;
    }
    .label-scan {
      font-size: 7px;
      font-weight: 700;
      letter-spacing: 1px;
      color: #333;
      margin-bottom: 2px;
    }
    .label-sub {
      font-size: 6px;
      color: #888;
      letter-spacing: 0.5px;
    }
    @media print {
      body { padding: 0.5in 0.19in; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    }
  </style>
</head>
<body>
  <div class="page">
    ${stickers}
  </div>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 1000); };
  </script>
</body>
</html>`;
}

export default function PrintStickers() {
  const { user, isLoadingAuth } = useAuth();
  const [count, setCount] = useState(30);

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    api.auth.redirectToLogin(window.location.href);
    return null;
  }

  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    printWindow.document.write(buildPrintHtml(count));
    printWindow.document.close();
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
          <Link to="/dashboard">
            <Button variant="ghost" size="sm" className="gap-1">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              <span className="hidden sm:inline">{t("Dashboard")}</span>
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-xl mx-auto px-4 py-12">
        <h1 className="font-fraunces text-3xl font-medium mb-2">{t("Print Stickers")}</h1>
        <p className="text-muted-foreground text-sm mb-8 max-w-md">
          {rich("Print QR stickers sized for <0>Avery 5160</0> labels (or any 2⅝\" × 1\" sheet). Place one inside the front cover of each book — scan to register it later.", {}, [<strong />])}
        </p>

        {/* How it works */}
        <div className="bg-accent/50 border border-border rounded-2xl p-5 mb-8">
          <p className="text-sm font-medium text-foreground mb-3">{t("How it works")}</p>
          <ol className="space-y-2 text-sm text-muted-foreground list-none">
            {[
              { icon: "🖨️", text: t("Print this sheet — each sticker has a unique QR code.") },
              { icon: "📖", text: t("Peel and place one inside the front cover of any book.") },
              { icon: "📱", text: t("Scan the sticker to register the book via ISBN — done.") },
            ].map((s, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="text-base mt-0.5">{s.icon}</span>
                <span>{s.text}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Count input */}
        <div className="flex items-center gap-3 mb-8">
          <label className="text-sm font-medium text-foreground whitespace-nowrap">{t("Number of stickers")}</label>
          <Input
            type="number"
            min={1}
            max={300}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(300, parseInt(e.target.value) || 1)))}
            className="w-24"
          />
          <span className="text-xs text-muted-foreground">
            {tn(Math.ceil(count / 30), "= {count} sheet (30 per sheet)", "= {count} sheets (30 per sheet)")}
          </span>
        </div>

        <Button onClick={handlePrint} size="lg" className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
          <Printer className="w-4 h-4" /> {tn(count, "Print {count} Sticker", "Print {count} Stickers")}
        </Button>
      </div>
    </div>
  );
}