import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";

// HTML overlay for the 3D shelf: browse navigation + the inspection panel.
// Pure presentation — all actions funnel through props.
export default function Shelf3DOverlay({
  books,
  selectedBook,
  onClose,
  onNav,
  onBorrow,
  onWaitlist,
  onDetails,
}) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {/* Browse-mode navigation */}
      {!selectedBook && (
        <div className="absolute inset-0">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-auto">
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full shadow-md bg-card/90 backdrop-blur"
              onClick={() => onNav?.({ dir: -0.6 })}
              aria-label="Scroll left"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
          </div>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-auto">
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full shadow-md bg-card/90 backdrop-blur"
              onClick={() => onNav?.({ dir: 0.6 })}
              aria-label="Scroll right"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 pointer-events-auto">
            {books.map((b, i) => (
              <button
                key={b.id || i}
                onClick={() => onNav?.({ index: i })}
                className="w-1.5 h-1.5 rounded-full bg-primary/30 hover:bg-primary/70 transition-colors"
                aria-label={`Jump to book ${i + 1}`}
              />
            ))}
          </div>

          <p className="absolute top-3 left-1/2 -translate-x-1/2 text-xs text-muted-foreground/70 pointer-events-none whitespace-nowrap">
            Drag · scroll · arrow keys to browse · click a book to inspect
          </p>
        </div>
      )}

      {/* Inspection panel */}
      {selectedBook && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(92vw,460px)] pointer-events-auto">
          <div className="bg-card/95 backdrop-blur border border-border rounded-2xl p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-playfair text-lg font-medium truncate">{selectedBook.title}</h3>
                {selectedBook.author && (
                  <p className="text-sm text-muted-foreground truncate">{selectedBook.author}</p>
                )}
              </div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="mt-2 flex items-center gap-2 flex-wrap">
              {selectedBook.status === "available" ? (
                <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">
                  Available
                </span>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                  Checked out
                </span>
              )}
              {selectedBook.published_year && (
                <span className="text-xs text-muted-foreground">{selectedBook.published_year}</span>
              )}
              {selectedBook.publisher && (
                <span className="text-xs text-muted-foreground truncate">{selectedBook.publisher}</span>
              )}
            </div>

            <div className="mt-4 flex gap-2 flex-wrap">
              {selectedBook.status === "available" ? (
                <Button
                  size="sm"
                  onClick={() => onBorrow?.(selectedBook)}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  Borrow
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => onWaitlist?.(selectedBook)}>
                  Join waitlist
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => onDetails?.(selectedBook)}>
                Details
              </Button>
              <Button size="sm" variant="ghost" onClick={onClose}>
                Back to shelf
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}