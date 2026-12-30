import { CheckCircle2, Clock, UserPlus, BookOpen } from "lucide-react";
import { t } from "@/i18n";

const CHIP = "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium";

/**
 * Guest-loan state for a book lent to someone who isn't on Shelf yet.
 * The lender's handoff record and the recipient's receipt confirmation are
 * tracked separately, so both show here.
 */
export default function GuestLoanStatus({ loan }) {
  if (!loan) return null;
  const confirmed = !!loan.recipient_confirmed_at;
  const handedOver = loan.status === "handed_over";

  return (
    <div className="flex flex-wrap items-center gap-1 mt-1">
      {!loan.claimed_at && <span className={`${CHIP} bg-amber-100 text-amber-900`}>
        <UserPlus className="w-3 h-3" />
        {t("Guest")}
      </span>}
      <span className={`${CHIP} ${handedOver ? "bg-green-100 text-green-800" : "bg-muted text-muted-foreground"}`}>
        <BookOpen className="w-3 h-3" />
        {handedOver ? t("Handed over") : t("Not handed over")}
      </span>
      <span className={`${CHIP} ${confirmed ? "bg-green-100 text-green-800" : "bg-muted text-muted-foreground"}`}>
        {confirmed ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
        {confirmed ? t("Receipt confirmed") : t("Awaiting receipt")}
      </span>
    </div>
  );
}