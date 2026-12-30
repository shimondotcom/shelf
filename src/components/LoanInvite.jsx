import { useEffect, useState } from "react";
import { Check, Copy, Loader2, MessageCircle, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

// The address wa.me redirects to, as in WhatsAppInvite.jsx. With a number, it opens that chat.
const sendUrl = ({ phone, message }) =>
  `https://api.whatsapp.com/send?${phone ? `phone=${phone.replace(/\D/g, "")}&` : ""}text=${encodeURIComponent(message)}`;

/**
 * The message a lender sends whoever has their book. Its link opens Dewey, who puts the loan on
 * the borrower's account (functions/shared/loanLinks.ts).
 */
export default function LoanInvite({ invite, name }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Could not copy", e);
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <p className="font-medium text-base">{t("One more step: send them this")}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {name
            ? t("The book is marked as lent. When {name} taps the link and presses send, it's on their Shelf too and you're friends.", { name })
            : t("The book is marked as lent. When they tap the link and press send, it's on their Shelf too and you're friends.")}
        </p>
      </div>
      <p dir="auto" className="text-sm whitespace-pre-wrap break-words bg-muted rounded-xl p-3">{invite.message}</p>
      <Button asChild className="w-full min-touch gap-2">
        <a href={sendUrl(invite)} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" /> {t("Send on WhatsApp")}</a>
      </Button>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {invite.phone && <bdi dir="ltr" className="whitespace-nowrap">{invite.phone}</bdi>}
        </p>
        <Button type="button" variant="ghost" onClick={copy} className="gap-1.5 text-muted-foreground">
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? t("Copied") : t("Copy")}
        </Button>
      </div>
    </div>
  );
}

// The same later, from the Lending page.
export function LoanInviteDialog({ book, onClose }) {
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.functions.invoke("getLoanInvite", { book_id: book.id })
      .then((res) => setInvite(res.data), (e) => setError(e?.response?.data?.error || t("Something went wrong. Please try again.")));
  }, [book.id]);

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label={book.title}>
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl p-5 max-h-[calc(100vh-2rem)] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-3">
          <p className="font-fraunces text-lg font-medium pt-1.5"><bdi>{book.title}</bdi></p>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("Close")} className="min-touch shrink-0"><X className="w-4 h-4" /></Button>
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p>
          : invite ? <LoanInvite invite={invite} name={(book.borrower_name || "").includes("@") ? "" : book.borrower_name} />
            : <Loader2 className="w-5 h-5 animate-spin mx-auto my-8 text-muted-foreground" />}
      </div>
    </div>
  );
}
