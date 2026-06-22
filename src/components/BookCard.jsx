import { useState } from "react";
import { Trash2, QrCode, BookOpen, BookMarked } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import QRCodeDisplay from "./QRCodeDisplay";

export default function BookCard({ book, isOwner, onCheckout, onLend, onDeleted, onUpdated }) {
  const [showQR, setShowQR] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const handleToggleReading = async (e) => {
    e.stopPropagation();
    setToggling(true);
    const newStatus = book.status === "personal" ? "available" : "personal";
    const updated = await base44.entities.Book.update(book.id, { status: newStatus });
    onUpdated?.(updated);
    setToggling(false);
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${book.title}"?`)) return;
    setDeleting(true);
    await base44.entities.Book.delete(book.id);
    onDeleted?.(book.id);
  };

  const statusConfig = {
    available: { dot: "bg-green-400", label: "Available", pill: "bg-green-50 text-green-700 border-green-200" },
    checked_out: { dot: "bg-amber-400", label: "Out on Loan", pill: "bg-amber-50 text-amber-700 border-amber-200" },
    pending: { dot: "bg-blue-400", label: "Reserved", pill: "bg-blue-50 text-blue-700 border-blue-200" },
    personal: { dot: "bg-slate-400", label: "Personal", pill: "bg-slate-50 text-slate-600 border-slate-200" },
  };
  const status = statusConfig[book.status] || statusConfig.available;

  return (
    <div className="group relative bg-card border border-border rounded-xl overflow-hidden hover:shadow-md transition-shadow">
      {/* Cover */}
      <div
        className="aspect-[2/3] bg-accent cursor-pointer relative overflow-hidden"
        onClick={onCheckout}
      >
        {book.cover_image ? (
          <img src={book.cover_image} alt={book.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
        )}
        {/* Status indicator dot */}
        <div className={`absolute top-2 right-2 w-2.5 h-2.5 rounded-full ${status.dot} border border-white shadow-sm`} />

        {/* Overlay on hover */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
      </div>

      {/* Info */}
      <div className="p-2.5">
        <p className="text-xs font-medium leading-tight line-clamp-2 text-foreground">{book.title}</p>
        {book.author && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{book.author}</p>}
        <span className={`inline-block mt-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded border ${status.pill}`}>
          {status.label}
        </span>

        {/* Owner action buttons */}
        {isOwner && (
          <div className="mt-2 flex flex-col gap-1">
            {(book.status === "available" || book.status === "checked_out") && (
              <Button
                size="sm"
                variant="outline"
                className="w-full h-7 text-[10px] px-2"
                onClick={(e) => { e.stopPropagation(); onLend?.(); }}
              >
                {book.status === "checked_out" ? "Return / Manage" : "Lend Book"}
              </Button>
            )}
            {book.status !== "checked_out" && book.status !== "pending" && (
              <Button
                size="sm"
                variant="ghost"
                className="w-full h-7 text-[10px] px-2 text-muted-foreground"
                onClick={handleToggleReading}
                disabled={toggling}
              >
                {book.status === "personal"
                  ? <><BookMarked className="w-3 h-3 mr-1" />Mark Available</>
                  : <><BookOpen className="w-3 h-3 mr-1" />Currently Reading</>
                }
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Hover actions (QR + delete) */}
      {isOwner && (
        <div className="absolute top-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-1">
          <Button
            size="icon"
            variant="secondary"
            className="w-7 h-7 bg-white/90 hover:bg-white shadow-sm"
            onClick={(e) => { e.stopPropagation(); setShowQR(true); }}
          >
            <QrCode className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="icon"
            variant="secondary"
            className="w-7 h-7 bg-white/90 hover:bg-white shadow-sm text-red-500 hover:text-red-600"
            onClick={(e) => { e.stopPropagation(); handleDelete(); }}
            disabled={deleting}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}

      {showQR && (
        <QRCodeDisplay bookId={book.id} bookTitle={book.title} onClose={() => setShowQR(false)} />
      )}
    </div>
  );
}