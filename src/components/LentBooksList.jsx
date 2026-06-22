import { useState } from "react";
import { Clock, Mail, CheckCircle, AlertCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { format, differenceInDays, isPast } from "date-fns";

export default function LentBooksList({ books, onUpdated }) {
  const [requestingExtension, setRequestingExtension] = useState(null);
  const [extensionDays, setExtensionDays] = useState(7);
  const [extensionReason, setExtensionReason] = useState("");
  const [sending, setSending] = useState(false);

  const handleRequestExtension = async (book) => {
    setRequestingExtension(book.id);
    setSending(true);
    try {
      const newDueDate = new Date();
      newDueDate.setDate(newDueDate.getDate() + extensionDays);
      
      await base44.functions.invoke("handleExtensionRequest", {
        action: "request",
        book_id: book.id,
        book_title: book.title,
        library_id: book.library_id,
        requested_due_date: newDueDate.toISOString().split("T")[0],
        reason: extensionReason,
      });
      setRequestingExtension(null);
      setExtensionDays(7);
      setExtensionReason("");
    } catch (err) {
      console.error("Failed to request extension:", err);
    } finally {
      setSending(false);
    }
  };

  const getStatusColor = (dueDate) => {
    const daysLeft = differenceInDays(new Date(dueDate), new Date());
    if (daysLeft < 0) return "text-red-600 bg-red-50 border-red-200";
    if (daysLeft <= 3) return "text-amber-600 bg-amber-50 border-amber-200";
    return "text-green-600 bg-green-50 border-green-200";
  };

  const getStatusText = (dueDate) => {
    const daysLeft = differenceInDays(new Date(dueDate), new Date());
    if (daysLeft < 0) return `${Math.abs(daysLeft)} days overdue`;
    if (daysLeft === 0) return "Due today";
    if (daysLeft === 1) return "1 day left";
    return `${daysLeft} days left`;
  };

  if (books.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed border-border rounded-xl">
        <p className="text-muted-foreground text-sm">No books currently lent out</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {books.map((book) => {
        const statusClass = getStatusColor(book.due_date);
        const statusText = getStatusText(book.due_date);
        const isOverdue = isPast(new Date(book.due_date));

        return (
          <div key={book.id} className="bg-card border border-border rounded-xl p-4">
            <div className="flex gap-4 items-start">
              {/* Cover */}
              {book.cover_image ? (
                <img src={book.cover_image} alt={book.title} className="w-12 h-18 rounded object-cover shrink-0" />
              ) : (
                <div className="w-12 h-18 bg-accent rounded flex items-center justify-center text-2xl shrink-0">📖</div>
              )}

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm leading-snug truncate">{book.title}</p>
                {book.author && <p className="text-xs text-muted-foreground">{book.author}</p>}
                
                <div className="flex flex-wrap gap-3 mt-2 text-xs">
                  <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${statusClass}`}>
                    <Clock className="w-3 h-3" />
                    <span className="font-medium">{statusText}</span>
                  </div>
                  <div className="text-muted-foreground flex items-center gap-1">
                    <span>Borrower:</span>
                    <span className="font-medium text-foreground">{book.borrower_name || book.borrower_email}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => onUpdated?.(book)}
                  >
                    <CheckCircle className="w-3.5 h-3.5 mr-1" />
                    Mark Returned
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      // Open email client
                      window.location.href = `mailto:${book.borrower_email}?subject=About "${book.title}"&body=Hi ${book.borrower_name || 'there'},\n\nI hope you're enjoying the book!\n\nBest regards`;
                    }}
                  >
                    <Mail className="w-3.5 h-3.5 mr-1" />
                    Message
                  </Button>
                  {isOverdue && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs text-amber-600 border-amber-200 hover:bg-amber-50"
                      onClick={() => handleRequestExtension(book)}
                      disabled={requestingExtension === book.id || sending}
                    >
                      {requestingExtension === book.id ? (
                        <AlertCircle className="w-3.5 h-3.5 mr-1 animate-spin" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 mr-1" />
                      )}
                      Request Extension
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Extension Request Modal */}
      {requestingExtension && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl p-6">
            <h3 className="font-medium text-lg mb-4">Request Extension</h3>
            <p className="text-sm text-muted-foreground mb-4">
              How many extra days do you need?
            </p>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Extra Days</label>
                <div className="flex gap-2">
                  {[7, 14, 21, 30].map((days) => (
                    <button
                      key={days}
                      onClick={() => setExtensionDays(days)}
                      className={`flex-1 py-2 text-sm rounded-lg border ${
                        extensionDays === days
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background border-border hover:bg-accent"
                      }`}
                    >
                      +{days}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground mb-2 block">Reason (optional)</label>
                <textarea
                  value={extensionReason}
                  onChange={(e) => setExtensionReason(e.target.value)}
                  placeholder="Briefly explain why you need more time..."
                  className="w-full p-3 text-sm border border-border rounded-lg resize-none"
                  rows={3}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRequestingExtension(null);
                    setExtensionDays(7);
                    setExtensionReason("");
                  }}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleRequestExtension(books.find(b => b.id === requestingExtension))}
                  disabled={sending}
                  className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {sending ? "Sending..." : "Send Request"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}