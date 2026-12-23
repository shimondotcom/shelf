import { Link } from "react-router-dom";
import { CheckCircle2, Circle, Sticker, BookPlus, LibraryBig, Share2, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const steps = [
  {
    key: "stickers",
    icon: Sticker,
    title: t("Place your stickers"),
    desc: t("Stick a QR label inside the front cover of each book. You can use stickers we gave you, or print your own."),
    action: { label: t("Print Stickers"), to: "/print-stickers" },
    // always shown as actionable — user decides if they already have them
    manualDismiss: true,
  },
  {
    key: "books",
    icon: BookPlus,
    title: t("Add your books"),
    desc: t("Add the books in your collection so people can discover and borrow them."),
    action: { label: t("Add a Book"), onClick: true },
  },
  {
    key: "library",
    icon: LibraryBig,
    title: t("Set up your library"),
    desc: t("Give your library a name, address and description so neighbors can find it."),
    action: { label: t("Create Library"), onClick: true },
  },
  {
    key: "share",
    icon: Share2,
    title: t("Share your library link"),
    desc: t("Send your public library link to friends or post it online so people can browse your shelf."),
    action: { label: t("Copy Link"), onClick: true },
  },
];

export default function OnboardingChecklist({ library, books, onAddBook, onEditLibrary, onDismiss }) {
  const completed = {
    stickers: !!localStorage.getItem("shelf_stickers_done"),
    books: books.length > 0,
    library: !!library,
    share: !!localStorage.getItem("shelf_share_done"),
  };

  const allDone = Object.values(completed).every(Boolean);

  const handleShare = () => {
    if (!library) return;
    const url = `${window.location.origin}/library/${library.id}`;
    navigator.clipboard.writeText(url);
    localStorage.setItem("shelf_share_done", "1");
    window.location.reload();
  };

  const handleStickersDone = () => {
    localStorage.setItem("shelf_stickers_done", "1");
    window.location.reload();
  };

  if (allDone) return null;

  const completedCount = Object.values(completed).filter(Boolean).length;

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden mb-8">
      <div className="px-5 py-4 border-b border-border flex items-center justify-between">
        <div>
          <h2 className="font-fraunces text-lg font-medium">{t("Getting started")}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{t("{completedCount} of {count} steps complete", { completedCount, count: steps.length })}</p>
        </div>
        <button onClick={onDismiss} className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
          {t("Dismiss")}
        </button>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-muted">
        <div
          className="h-1 bg-primary transition-all duration-500"
          style={{ width: `${(completedCount / steps.length) * 100}%` }}
        />
      </div>

      <div className="divide-y divide-border">
        {steps.map((step) => {
          const done = completed[step.key];
          const Icon = step.icon;

          return (
            <div key={step.key} className={`flex items-start gap-4 px-5 py-4 ${done ? "opacity-50" : ""}`}>
              <div className="mt-0.5 shrink-0">
                {done
                  ? <CheckCircle2 className="w-5 h-5 text-primary" />
                  : <Circle className="w-5 h-5 text-muted-foreground" />
                }
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${done ? "line-through text-muted-foreground" : "text-foreground"}`}>
                  {step.title}
                </p>
                {!done && <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{step.desc}</p>}
              </div>
              {!done && (
                <div className="shrink-0">
                  {step.key === "stickers" && (
                    <div className="flex gap-2">
                      <Link to="/print-stickers">
                        <Button size="sm" variant="outline" className="text-xs h-7">{t("Print Stickers")}</Button>
                      </Link>
                      <Button size="sm" variant="ghost" className="text-xs h-7 text-muted-foreground" onClick={handleStickersDone}>
                        {t("I have them ✓")}
                      </Button>
                    </div>
                  )}
                  {step.key === "books" && (
                    <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs h-7 gap-1" onClick={onAddBook}>
                      {t("Add Book")} <ChevronRight className="w-3 h-3 rtl:rotate-180" />
                    </Button>
                  )}
                  {step.key === "library" && (
                    <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs h-7 gap-1" onClick={onEditLibrary}>
                      {library ? t("Edit Library") : t("Create Library")} <ChevronRight className="w-3 h-3 rtl:rotate-180" />
                    </Button>
                  )}
                  {step.key === "share" && library && (
                    <Button size="sm" variant="outline" className="text-xs h-7 gap-1" onClick={handleShare}>
                      {t("Copy Link")} <ChevronRight className="w-3 h-3 rtl:rotate-180" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}