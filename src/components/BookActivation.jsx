import { useState } from "react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Loader2, BookOpen, CheckCircle2 } from "lucide-react";
import { locale, rich, t } from "@/i18n";
import { personName, shownEmail } from "@/lib/personName";

const STEPS = ["welcome", "details", "confirm"];

export default function BookActivation({ book, library, user, onActivated }) {
  const [step, setStep] = useState("welcome");
  const [saving, setSaving] = useState(false);

  const handleActivate = async () => {
    setSaving(true);
    const today = new Date().toISOString().split("T")[0];
    const dueDate = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    // Check out the book to this user
    await api.entities.Book.update(book.id, {
      status: "checked_out",
      borrower_name: user.full_name || shownEmail(user.email),
      borrower_email: user.email,
      checked_out_date: today,
      due_date: dueDate,
    });

    // Record lending history
    await api.entities.LendingHistory.create({
      book_id: book.id,
      book_title: book.title,
      library_id: book.library_id,
      borrower_name: user.full_name || shownEmail(user.email),
      borrower_email: user.email,
      checked_out_date: today,
      due_date: dueDate,
      status: "out",
    });

    setSaving(false);
    onActivated();
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
      <div className="max-w-sm w-full">
        {/* Logo */}
        <div className="text-center mb-6">
          <div className="text-4xl mb-1">📚</div>
          <p className="font-fraunces text-lg text-primary">Shelf</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full transition-all ${
                step === s ? "bg-primary w-4" :
                STEPS.indexOf(step) > i ? "bg-primary/50" : "bg-border"
              }`} />
            </div>
          ))}
        </div>

        {step === "welcome" && (
          <div className="text-center space-y-4">
            <div className="text-3xl">👋</div>
            <h1 className="font-fraunces text-2xl font-medium">{t("You found a book!")}</h1>
            <p className="text-muted-foreground text-sm">
              {t("You're about to borrow a book through Shelf, a community book-sharing network.")}
            </p>
            <Button
              onClick={() => setStep("details")}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {t("See Book Details")}
            </Button>
          </div>
        )}

        {step === "details" && (
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              {/* Shelf header */}
              <div className="bg-primary px-4 py-2.5 flex items-center gap-2">
                <span className="text-base">📚</span>
                <span className="font-fraunces text-sm font-semibold text-primary-foreground">Shelf</span>
              </div>
              <div className="p-5 flex gap-4 items-start">
                {book.cover_image ? (
                  <img src={book.cover_image} alt={book.title} className="w-16 rounded-lg shadow object-cover shrink-0" />
                ) : (
                  <div className="w-16 h-24 bg-accent rounded-lg flex items-center justify-center shrink-0">
                    <BookOpen className="w-6 h-6 text-muted-foreground" />
                  </div>
                )}
                <div>
                  <h2 className="font-fraunces text-lg font-medium leading-tight"><bdi>{book.title}</bdi></h2>
                  {book.author && <p className="text-sm text-muted-foreground mt-0.5">{t("by {author}", { author: book.author })}</p>}
                  {book.published_year && <p className="text-xs text-muted-foreground mt-1">{book.published_year}</p>}
                  {library && (
                    <p className="text-xs text-muted-foreground mt-2 border-t border-border pt-2">
                      {rich("From <0>{name}</0>", { name: library.name }, [<strong />])}
                    </p>
                  )}
                </div>
              </div>
              {book.description && (
                <p className="text-xs text-muted-foreground px-5 pb-4 line-clamp-3">{book.description}</p>
              )}
            </div>

            <div className="bg-accent/50 border border-border rounded-xl p-4 text-sm space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span>{rich("You'll have <0>3 weeks</0> to return this book", {}, [<strong />])}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span>{rich("Borrowing is <0>completely free</0>", {}, [<strong />])}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span>{t("Return to the same shelf when done")}</span>
              </div>
            </div>

            <Button
              onClick={() => setStep("confirm")}
              disabled={book.status !== "available"}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {book.status === "available" ? t("Continue to Borrow") : t("Book is not available")}
            </Button>
            {book.status !== "available" && (
              <p className="text-xs text-center text-muted-foreground">{t("This book is currently checked out.")}</p>
            )}
          </div>
        )}

        {step === "confirm" && (
          <div className="space-y-4">
            <div className="text-center">
              <div className="text-3xl mb-2">📖</div>
              <h1 className="font-fraunces text-2xl font-medium mb-1">{t("Add to your shelf?")}</h1>
              <p className="text-muted-foreground text-sm">
                {rich("Borrowing as <0>{fullName}</0>", { fullName: personName(user.full_name, user.email, t("You")) }, [<strong />])}
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 text-sm space-y-2 text-muted-foreground">
              <div className="flex justify-between">
                <span>{t("Book")}</span>
                <span className="font-medium text-foreground line-clamp-1 max-w-[60%] text-end"><bdi>{book.title}</bdi></span>
              </div>
              <div className="flex justify-between">
                <span>{t("Due back")}</span>
                <span className="font-medium text-foreground">
                  {new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toLocaleDateString(locale)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{t("Library")}</span>
                <span className="font-medium text-foreground">{library?.name || "—"}</span>
              </div>
            </div>

            <Button
              onClick={handleActivate}
              disabled={saving}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("✓ Confirm & Add to My Shelf")}
            </Button>
            <Button variant="ghost" onClick={() => setStep("details")} className="w-full text-muted-foreground">
              {t("Go back")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}