import { useState } from "react";
import { Trash2, Bell, UsersRound } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ShareToGroupsModal from "@/components/groups/ShareToGroupsModal";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";

export default function BookCard({ book, isOwner, onCheckout, onLend, onDeleted, onUpdated, onClick, onJoinWaitlist }) {
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const handleToggleReading = async (e) => {
    e.stopPropagation();
    setToggling(true);
    const newStatus = book.status === "personal" ? "available" : "personal";
    const updated = await base44.entities.Book.update(book.id, {
      status: newStatus,
      status_updated_at: new Date().toISOString(),
    });
    onUpdated?.(updated);
    setToggling(false);
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete book?",
      description: `"${book.title}" will be permanently removed from your library.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    setDeleting(true);
    await base44.entities.Book.delete(book.id);
    onDeleted?.(book.id);
  };

  const statusConfig = {
    available: { dot: "bg-green-400", label: "Available", pill: "bg-green-50 text-green-700 border-green-200" },
    checked_out: { dot: "bg-amber-400", label: "Out on Loan", pill: "bg-amber-50 text-amber-700 border-amber-200" },
    personal: { dot: "bg-slate-400", label: "Currently Reading", pill: "bg-slate-50 text-slate-600 border-slate-200" },
  };
  const status = statusConfig[book.status] || statusConfig.available;

  return (
    <div className="group relative bg-card border border-border rounded-xl overflow-hidden hover:shadow-md transition-shadow flex flex-col h-full">
      {/* Cover */}
      <div
        className="aspect-[2/3] bg-accent cursor-pointer relative overflow-hidden"
        onClick={onClick || onCheckout}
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
      <div className="p-2.5 flex flex-col flex-1">
        {/* Fixed-height title block so cards with shorter titles still align their buttons */}
        <p className="text-xs font-medium leading-tight line-clamp-2 text-foreground min-h-[2rem]">{book.title}</p>
        {book.author && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{book.author}</p>}
        <span className={`inline-block mt-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded border ${status.pill} self-start`}>
          {status.label}
        </span>

        {/* Borrow button for non-owners */}
        {!isOwner && book.status === "available" && (
          <div className="mt-auto pt-2">
            <Button
              size="sm"
              className="w-full h-8 text-xs font-medium"
              onClick={(e) => { e.stopPropagation(); onCheckout?.(); }}
            >
              Borrow
            </Button>
          </div>
        )}

        {/* Waitlist button for non-owners when the book is out on loan */}
        {!isOwner && book.status === "checked_out" && onJoinWaitlist && (
          <div className="mt-auto pt-2">
            <Button
              size="sm"
              variant="outline"
              className="w-full h-8 text-xs font-medium gap-1.5"
              onClick={(e) => { e.stopPropagation(); onJoinWaitlist(); }}
            >
              <Bell className="w-3.5 h-3.5" /> Join Waitlist
            </Button>
          </div>
        )}

        {/* Owner action buttons */}
        {isOwner && book.status !== "checked_out" && (
          <div className="mt-auto pt-2 flex flex-col gap-1">
            {book.status === "available" && (
              <Button
                size="sm"
                variant="outline"
                className="w-full h-7 text-[10px] px-2"
                onClick={(e) => { e.stopPropagation(); onLend?.(); }}
              >
                Lend Book
              </Button>
            )}
            <Button
              size="sm"
              variant={book.status === "personal" ? "default" : "outline"}
              className={`w-full h-7 text-[10px] px-2 ${book.status === "personal" ? "bg-slate-600 hover:bg-slate-700 text-white" : ""}`}
              onClick={(e) => { e.stopPropagation(); handleToggleReading(e); }}
              disabled={toggling}
            >
              {book.status === "personal" ? "✓ Currently Reading" : "Mark as Reading"}
            </Button>
          </div>
        )}
        {isOwner && book.status === "checked_out" && (
          <div className="mt-auto pt-2">
            <Button
              size="sm"
              variant="outline"
              className="w-full h-7 text-[10px] px-2"
              onClick={(e) => { e.stopPropagation(); onLend?.(); }}
            >
              Return / Manage
            </Button>
          </div>
        )}
      </div>

      {/* Hover actions (share with groups / delete) */}
      {isOwner && (
        <div className="absolute top-2 left-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            size="icon"
            variant="secondary"
            className={`w-7 h-7 shadow-sm ${book.shared_group_ids?.length ? "bg-primary/10 text-primary hover:bg-primary/20" : "bg-white/90 hover:bg-white text-foreground"}`}
            onClick={(e) => { e.stopPropagation(); setShowShare(true); }}
            title="Share with groups"
          >
            <UsersRound className="w-3.5 h-3.5" />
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

      {showShare && (
        <ShareToGroupsModal
          book={book}
          onSaved={(updated) => { setShowShare(false); onUpdated?.(updated); }}
          onClose={() => setShowShare(false)}
        />
      )}
    </div>
  );
}