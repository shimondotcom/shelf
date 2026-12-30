import { useEffect, useState } from "react";
import { Bell, CalendarClock, Camera, Check, Loader2, MapPin, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { locale, t, tServer } from "@/i18n";
import { useAuth } from "@/lib/AuthContext";
import { photoToSend } from "@/lib/squarePhoto";
import { keptUntil } from "../../functions/shared/pickupLimit.ts";

// How an approved book gets from its owner to the person borrowing it: left somewhere to be
// picked up, or a time and place to meet. Both sides see it; Dewey does the same on WhatsApp.
// The text can be an address, so it's only ever shown here and in their chat.
//   role: "lender" | "borrower" (whoever is looking), name: the other person
//   friend: they probably know where the lender lives, so it starts with "At my place"
//   stranger: they only share a group, so think twice about an address
//   unknown: the lender said they don't know them (howKnown in functions/shared/deposits.ts), so
//   meeting comes first. Only for the lender: the borrower must never see a difference.
export default function HandoverPlan({ request, role, name, friend = false, stranger = false, unknown = false, onChange, onPickedUp }) {
  const plan = request.handover;
  const [writing, setWriting] = useState(null); // "pickup" | "meet"
  const [text, setText] = useState("");
  const [remember, setRemember] = useState(true); // the pickup place, for their next book
  const [photo, setPhoto] = useState(null); // of where the book is: "keep" the one that's there, or base64
  const [reminded, setReminded] = useState(null);
  const [checks, setChecks] = useState(null); // after "I still want it"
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
    const { data } = await api.functions.invoke("arrangeHandover", { request_id: request.id, action, text, remember: action === "pickup" && remember, photo: action !== "pickup" || !photo ? null : photo === "keep" ? photo : { data: photo } });
    if (data.pickup_place) updateUser({ pickup_place: data.pickup_place });
    setWriting(null);
    onChange(data.handover);
  });
  const remind = () => run(async () => {
    const { data } = await api.functions.invoke("arrangeHandover", { request_id: request.id, action: "remind" });
    setReminded(data.sent === "later" ? t("Shelf doesn't send reminders on Shabbat or Jewish holidays, so {name} gets it afterwards.", { name })
      : data.sent === "already" ? t("{name} already got a reminder today.", { name })
        : data.sent ? t("✓ Reminder sent to {name}", { name }) : t("We can't reach {name} right now, so it's best to ask them yourself.", { name }));
  });
  const stillWant = () => run(async () => {
    const { data } = await api.functions.invoke("arrangeHandover", { request_id: request.id, action: "not_yet" });
    setChecks(data.handover_checks);
  });
  const choosePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPhoto(await photoToSend(file));
    } catch {
      alert(t("That photo couldn't be opened. Please try another."));
    }
  };
  const pickedUp = () => run(async () => {
    await api.functions.invoke("respondLendingRequest", { request_id: request.id, action: "handover" });
    onPickedUp();
  });
  const write = (how) => {
    const saved = how === "pickup" ? user?.pickup_place?.text : "";
    const usual = how === "pickup" && friend && !saved;
    setText((plan?.by === role && plan.how === how ? plan.text : saved) || (usual ? t("At my place.") : ""));
    setRemember(!usual);
    setPhoto(plan?.photo ? "keep" : null);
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
          {pickup && friend && `${t("If {name} doesn't know where you live, add your address. You can also say where you'll leave the book or add a door code.", { name })} `}
          {pickup && unknown && `${t("You don't know {name}, so you may prefer to meet instead of giving your address.", { name })} `}
          {pickup && stranger && !unknown && !friend && `${t("You aren't friends with {name}, you only share a group. If you'd rather not give your address, you can meet instead.", { name })} `}
          {pickup && !remember ? t("Only {name} sees this. We delete it once they have the book.", { name }) : t("Only {name} sees this.", { name })}
        </p>
        {pickup && (photo ? (
          <div className="relative w-fit">
            {photo === "keep" ? <SpotPhoto request={request} /> : <img src={`data:image/jpeg;base64,${photo}`} alt={t("Where the book is")} className="max-h-40 rounded-lg" />}
            <button type="button" onClick={() => setPhoto(null)} aria-label={t("Remove photo")} className="absolute top-1 end-1 rounded-full bg-black/60 p-1 text-white"><X className="w-3.5 h-3.5" /></button>
          </div>
        ) : (
          <label className="flex w-fit cursor-pointer items-center gap-1.5 text-sm font-medium text-primary focus-within:underline">
            <Camera className="w-4 h-4" /> {t("Add a photo of where it is")}
            <input type="file" accept="image/*" className="sr-only" onChange={choosePhoto} />
          </label>
        ))}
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
  // A book left for pickup is kept for them only so long (functions/shared/pickupLimit.ts).
  const until = keptUntil({ ...request, handover_checks: checks || request.handover_checks });
  const day = until?.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const canAgree = plan?.how === "meet" && !mine && !plan.agreed;

  return (
    <div className="mt-3 rounded-xl bg-muted/50 p-3 space-y-2">
      <p className="text-sm font-medium">{heading}</p>
      {plan && <p dir="auto" className="text-sm whitespace-pre-line break-words">{plan.text}</p>}
      {plan?.photo && <SpotPhoto request={request} />}
      {until && (
        <p className="text-xs text-muted-foreground">
          {role === "borrower" ? t("It's reserved for you until {day}. After that the request is cancelled, unless you say you still want it.", { day })
            : t("Reserved for {name} until {day}. If they don't pick it up or answer, we cancel the request and tell you both.", { name, day })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {mayHaveIt && (
          <Button size="sm" onClick={pickedUp} disabled={busy} className="gap-1">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} {leftForMe ? t("I picked it up") : t("I have the book")}
          </Button>
        )}
        {leftForMe && until && !checks && (
          <Button size="sm" variant="outline" onClick={stillWant} disabled={busy}>{t("I still want it")}</Button>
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
        {role === "lender" && plan?.how === "pickup" && !reminded && (
          <Button size="sm" variant="outline" onClick={remind} disabled={busy} className="gap-1">
            <Bell className="w-3.5 h-3.5" /> {t("Remind {name}", { name })}
          </Button>
        )}
        {!leftForMe && (
          <Button size="sm" variant="outline" onClick={() => write("meet")} disabled={busy} className="gap-1">
            <CalendarClock className="w-3.5 h-3.5" /> {plan?.how === "meet" ? t("Suggest another time") : t("Suggest a time to meet")}
          </Button>
        )}
      </div>
      {reminded && <p role="status" className="text-xs text-muted-foreground">{reminded}</p>}
    </div>
  );
}

// The photo of where the book is. Its link works for an hour and only for these two.
function SpotPhoto({ request }) {
  const [url, setUrl] = useState(null);
  const path = request.handover?.photo;
  useEffect(() => {
    let gone = false;
    setUrl(null);
    api.functions.invoke("arrangeHandover", { request_id: request.id, action: "view" })
      .then(({ data }) => { if (!gone) setUrl(data.photo_url); })
      .catch((e) => console.error("Failed to load the photo", e));
    return () => { gone = true; };
  }, [request.id, path]);
  if (!url) return null;
  return <a href={url} target="_blank" rel="noreferrer" className="block w-fit"><img src={url} alt={t("Where the book is")} className="max-h-40 rounded-lg" /></a>;
}
