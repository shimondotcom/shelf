import { useState } from "react";
import { CalendarClock, Check, Loader2, MapPin } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { t, tServer } from "@/i18n";
import { useAuth } from "@/lib/AuthContext";

// How an approved book gets from its owner to the person borrowing it: left somewhere to be
// picked up, or a time and place to meet. Both sides see it; Dewey does the same on WhatsApp.
// The text can be an address, so it's only ever shown here and in their chat.
//   role: "lender" | "borrower" (whoever is looking), name: the other person
//   friend: they know each other, so "At my place" is enough and an address isn't needed
//   stranger: they only share a group, so think twice about an address
//   unknown: the lender said they don't know them (howKnown in functions/shared/deposits.ts), so
//   meeting comes first. Only for the lender: the borrower must never see a difference.
export default function HandoverPlan({ request, role, name, friend = false, stranger = false, unknown = false, onChange, onPickedUp }) {
  const plan = request.handover;
  const [writing, setWriting] = useState(null); // "pickup" | "meet"
  const [text, setText] = useState("");
  const [remember, setRemember] = useState(true); // the pickup place, for their next book
  const [busy, setBusy] = useState(false);
  const { user, updateUser } = useAuth();

  const run = async (work) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      alert(tServer(e?.response?.data?.error) || t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const arrange = (action) => run(async () => {
    const { data } = await api.functions.invoke("arrangeHandover", { request_id: request.id, action, text, remember: action === "pickup" && remember });
    if (data.pickup_place) updateUser({ pickup_place: data.pickup_place });
    setWriting(null);
    onChange(data.handover);
  });
  const pickedUp = () => run(async () => {
    await api.functions.invoke("respondLendingRequest", { request_id: request.id, action: "handover" });
    onPickedUp();
  });
  const write = (how) => {
    const saved = how === "pickup" ? user?.pickup_place?.text : "";
    const usual = how === "pickup" && friend && !saved;
    setText((plan?.by === role && plan.how === how ? plan.text : saved) || (usual ? t("At my place.") : ""));
    setRemember(!usual);
    setWriting(how);
  };

  if (writing) {
    const pickup = writing === "pickup";
    return (
      <form className="mt-3 rounded-xl border border-border p-3 space-y-2" onSubmit={(e) => { e.preventDefault(); arrange(writing); }}>
        <label htmlFor={`handover-${request.id}`} className="block text-sm font-medium">
          {pickup ? t("Where can {name} pick it up?", { name }) : t("When and where do you want to meet?")}
        </label>
        <Textarea
          id={`handover-${request.id}`} dir="auto" required autoFocus rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={pickup ? t("The address, where you'll leave the book, and the door code if there is one") : t("For example: Sunday at 6, at the café on the corner")}
        />
        <p className="text-xs text-muted-foreground">
          {pickup && friend && `${t("You're friends, so you don't need to write your address. Add anything {name} should know, like where you'll leave it or a door code.", { name })} `}
          {pickup && unknown && `${t("You don't know {name}, so you may prefer to meet instead of giving your address.", { name })} `}
          {pickup && stranger && !unknown && !friend && `${t("You aren't friends with {name}, you only share a group. If you'd rather not give your address, you can meet instead.", { name })} `}
          {pickup && !remember ? t("Only {name} sees this. We delete it once they have the book.", { name }) : t("Only {name} sees this.", { name })}
        </p>
        {pickup && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={remember} onCheckedChange={(on) => setRemember(on === true)} /> {t("Remember this for my next book")}
          </label>
        )}
        <div className="flex gap-2">
          <Button size="sm" type="submit" disabled={busy || !text.trim()}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t("Send to {name}", { name })}
          </Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setWriting(null)} disabled={busy}>{t("Cancel")}</Button>
        </div>
      </form>
    );
  }

  const mine = plan?.by === role;
  const heading = !plan ? (role === "lender" ? t("How will {name} get the book?", { name }) : t("{name} said yes. You'll hear here how to get the book.", { name }))
    : plan.agreed ? t("You're meeting:")
      : plan.how === "pickup" ? (mine ? t("You told {name} where to pick it up:", { name }) : t("{name} left it for you here:", { name }))
        : mine ? t("You suggested this. Waiting for {name} to answer:", { name }) : t("{name} suggests meeting:", { name });
  const leftForMe = role === "borrower" && plan?.how === "pickup";
  // After meeting, or when Dewey asked whether they have it (handoverChecks.ts).
  const mayHaveIt = leftForMe || (role === "borrower" && (plan?.agreed || !!request.handover_checks?.borrower));
  const canAgree = plan?.how === "meet" && !mine && !plan.agreed;

  return (
    <div className="mt-3 rounded-xl bg-muted/50 p-3 space-y-2">
      <p className="text-sm font-medium">{heading}</p>
      {plan && <p dir="auto" className="text-sm whitespace-pre-line break-words">{plan.text}</p>}
      <div className="flex flex-wrap gap-2">
        {mayHaveIt && (
          <Button size="sm" onClick={pickedUp} disabled={busy} className="gap-1">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} {leftForMe ? t("I picked it up") : t("I have the book")}
          </Button>
        )}
        {canAgree && (
          <Button size="sm" onClick={() => arrange("agree")} disabled={busy} className="gap-1">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} {t("That works")}
          </Button>
        )}
        {role === "lender" && (
          <Button size="sm" variant="outline" onClick={() => write("pickup")} disabled={busy} className={`gap-1 ${unknown ? "order-1" : ""}`}>
            <MapPin className="w-3.5 h-3.5" /> {plan?.how === "pickup" ? t("Change it") : t("Leave it for pickup")}
          </Button>
        )}
        {!leftForMe && (
          <Button size="sm" variant="outline" onClick={() => write("meet")} disabled={busy} className="gap-1">
            <CalendarClock className="w-3.5 h-3.5" /> {plan?.how === "meet" ? t("Suggest another time") : t("Suggest a time to meet")}
          </Button>
        )}
      </div>
    </div>
  );
}
