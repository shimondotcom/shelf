import { useEffect, useRef } from "react";
import { X, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export default function QRCodeDisplay({ bookId, bookTitle, onClose }) {
  const canvasRef = useRef(null);
  const qrUrl = `${window.location.origin}/scan/${bookId}`;

  useEffect(() => {
    // Draw QR using a public API rendered as an image
    // We'll use the canvas to show the QR image
  }, [bookId]);

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrUrl)}`;

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = qrImageUrl;
    a.download = `shelf-${bookTitle.replace(/\s+/g, "-").toLowerCase()}.png`;
    a.click();
  };

  return (
    <div className="window-screen fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="window-box bg-card border border-border rounded-2xl w-full max-w-xs shadow-xl text-center flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
          <h2 className="font-fraunces text-lg font-medium">{t("QR Code")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>
        <div className="window-body p-6">
          <p className="text-sm text-muted-foreground mb-4 line-clamp-1">{bookTitle}</p>
          <img
            src={qrImageUrl}
            alt={t("QR Code")}
            className="w-48 h-48 mx-auto rounded-lg"
          />
          <p className="text-xs text-muted-foreground mt-4 break-all">{qrUrl}</p>
        </div>
        <div className="p-4 border-t border-border shrink-0">
          <Button onClick={handleDownload} variant="outline" className="w-full gap-2">
            <Download className="w-4 h-4" /> {t("Download QR Code")}
          </Button>
        </div>
      </div>
    </div>
  );
}