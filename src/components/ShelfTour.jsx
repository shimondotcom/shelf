import { useState } from "react";
import { Bell, Camera, Check, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { rich, t } from "@/i18n";

// The tour people get the first time they open the dashboard. /dashboard?tour=1 opens it
// again. Keep it to what someone needs to get going: add, invite, borrow, lend.

const Frame = ({ className, children }) => (
  <div aria-hidden="true" className={cn("h-44 rounded-xl bg-secondary border border-border overflow-hidden flex items-center justify-center p-4", className)}>
    {children}
  </div>
);

const COVERS = ["bg-primary", "bg-marigold", "bg-clay", "bg-[#2E3A4B]", "bg-[#8A9A7B]", "bg-[#B98B5E]"];

const BARCODE = "repeating-linear-gradient(90deg, #1c1a17 0 1px, transparent 1px 3px, #1c1a17 3px 5px, transparent 5px 6px)";

const AddPicture = () => (
  <Frame>
    <div className="relative p-3">
      {["top-0 start-0 border-t-2 border-s-2", "top-0 end-0 border-t-2 border-e-2", "bottom-0 start-0 border-b-2 border-s-2", "bottom-0 end-0 border-b-2 border-e-2"].map((corner) => (
        <span key={corner} className={cn("absolute w-4 h-4 border-foreground/50", corner)} />
      ))}
      <div className="grid grid-cols-6 gap-2">
        {COVERS.map((color) => (
          <div key={color} className={cn("w-9 h-14 rounded-sm shadow-sm flex items-end justify-end p-1", color)}>
            <span className="w-5 h-3.5 rounded-[1px] bg-white p-0.5"><span className="block w-full h-full" style={{ background: BARCODE }} /></span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border px-3 py-1 text-xs font-medium">
          <Check className="w-3.5 h-3.5 text-primary" /> {t("6 books found")}
        </span>
      </div>
    </div>
  </Frame>
);

const InvitePicture = () => (
  <Frame className="flex-col gap-2.5">
    <div className="self-end max-w-[80%] rounded-2xl rounded-ee-sm bg-primary text-primary-foreground px-3.5 py-2 text-sm">
      {t("Let's lend each other books. Tap to join me on Shelf 📚")}
    </div>
    <div className="self-start flex items-center gap-2 rounded-2xl rounded-es-sm bg-card border border-border px-3.5 py-2 text-sm">
      <Check className="w-4 h-4 text-primary shrink-0" /> {t("Alex joined and you're connected")}
    </div>
  </Frame>
);

const BorrowPicture = () => (
  <Frame className="gap-4">
    {[
      { title: t("Dune"), owner: t("Alex"), color: "bg-clay" },
      { title: t("Sapiens"), owner: t("Jordan"), color: "bg-[#2E3A4B]" },
      { title: t("Deep Work"), owner: t("Alex"), color: "bg-primary" },
    ].map((book) => (
      <div key={book.title} className="w-20 text-center">
        <div className={cn("h-24 rounded-md shadow-sm flex items-center justify-center p-1.5 font-fraunces text-sm font-semibold leading-tight text-white", book.color)}>
          {book.title}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground truncate">{book.owner}</p>
      </div>
    ))}
  </Frame>
);

const LendPicture = () => (
  <Frame className="flex-col gap-2.5">
    <div className="w-full max-w-xs rounded-xl bg-card border border-border p-3">
      <p className="text-sm mb-2.5">
        {rich("<0>{name}</0> wants <1>\"{book}\"</1>", { name: t("Alex"), book: t("Dune") }, [<span className="font-medium" />, <span className="font-medium text-primary" />])}
      </p>
      <div className="flex gap-2 text-xs font-medium text-center">
        <span className="flex-1 rounded-md bg-primary text-primary-foreground py-1.5">{t("Approve")}</span>
        <span className="flex-1 rounded-md bg-muted text-muted-foreground py-1.5">{t("Decline")}</span>
      </div>
    </div>
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Bell className="w-3.5 h-3.5" /> {t("Reminder sent before it's due")}
    </span>
  </Frame>
);

const STEPS = [
  {
    picture: AddPicture,
    title: t("Add your books with one photo"),
    text: t("Lay about six books face down and photograph the backs. Shelf reads the barcodes and fills in the rest. You can also text the photo to Dewey, our librarian, on WhatsApp."),
  },
  {
    picture: InvitePicture,
    title: t("Bring your people"),
    text: t("Send friends your invite from Friends. Or start a group for your building, family or book club, and everyone in it can borrow from each other."),
  },
  {
    picture: BorrowPicture,
    title: t("Borrow from people you know"),
    text: t("Browse shows the books your friends and groups have. Found one you like? Send a request, and the owner gets a message."),
  },
  {
    picture: LendPicture,
    title: t("Lend and get your books back"),
    text: t("Requests for your books wait on My shelf. Say yes and Shelf keeps track of who has the book and reminds them when it's due."),
  },
];

export default function ShelfTour({ hasBooks, onAddBooks, onBrowse, onClose }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const { picture: Picture, title, text } = STEPS[step];
  const last = step === STEPS.length - 1;

  const addBooks = async () => {
    setBusy(true);
    await onAddBooks();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl sm:rounded-2xl bg-card p-5 sm:p-6 gap-5 focus:outline-none"
        onOpenAutoFocus={(e) => { e.preventDefault(); e.currentTarget.focus(); }}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <p className="text-sm text-muted-foreground pe-8">
          {t("How Shelf works · {step} of {count}", { step: step + 1, count: STEPS.length })}
        </p>
        <Picture />
        <div className="space-y-2 sm:min-h-[7rem]" aria-live="polite">
          <DialogTitle className="font-fraunces text-xl leading-snug">{title}</DialogTitle>
          <DialogDescription className="text-[15px] leading-relaxed">{text}</DialogDescription>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {step === 0
            ? <Button variant="ghost" className="text-muted-foreground -ms-2" onClick={onClose}>{t("Skip")}</Button>
            : <Button variant="ghost" className="text-muted-foreground -ms-2" onClick={() => setStep(step - 1)} disabled={busy}>{t("Back")}</Button>}
          {!last && (
            <Button className="gap-1.5" onClick={() => setStep(step + 1)}>
              {t("Next")} <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </Button>
          )}
          {last && hasBooks && <Button onClick={onBrowse}>{t("See books to borrow")}</Button>}
          {last && !hasBooks && (
            <Button className="gap-2" onClick={addBooks} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} {t("Add my first books")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
