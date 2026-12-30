import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Camera, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import GroupShell from "@/components/groups/GroupShell";
import { parseDueDate } from "@/lib/loanDates";
import { photoToSend } from "@/lib/squarePhoto";
import { formatDate, t } from "@/i18n";

const errorText = (e) => e?.response?.data?.error || e?.message || t("Something went wrong. Please try again.");
const day = (d) => formatDate(parseDueDate(d), "MMMM d, yyyy");
const cardName = (c) => `${c.brand ? c.brand[0].toUpperCase() + c.brand.slice(1) : ""} •••• ${c.last4}`.trim();

// What's happening with this deposit, in one or two sentences for the person looking.
function story(d) {
  const v = {
    lender: d.lender_name || t("The owner"), borrower: d.borrower_name || t("the borrower"), amount: d.amount_text,
    due: d.due_date ? day(d.due_date) : "", from: d.claimable_from ? day(d.claimable_from) : "", chargeOn: d.charge_on ? day(d.charge_on) : "",
    title: d.book_title, until: d.damage_until ? day(d.damage_until) : "",
  };
  const mine = d.role === "borrower";
  if (d.damage) {
    if (d.status === "claimed") {
      return mine
        ? t("{lender} says this book came back badly damaged and asks you to pay {amount} for another copy. Your card is charged only if you agree. Please answer by {chargeOn}.", v)
        : t("{borrower} has until {chargeOn} to answer. If they agree, their card pays for another copy. If not, it's between the two of you.", v);
    }
    if (d.status === "charged" && mine) return t("You agreed to pay for another copy, and your card was charged {amount}.", v);
    if (d.status === "released") return t("Nothing was charged for the damage. Anything more is between the two of you.");
  }
  switch (d.status) {
    case "requested":
      return mine
        ? t("{lender} said yes, and asked for a {amount} deposit.", v)
        : t("Waiting for {borrower} to save a card. Hold on to the book until then.", v);
    case "saved":
      return mine
        ? t("Your card is saved and nothing was charged. Arrange a time with {lender} to pick up the book.", v)
        : t("{borrower} saved a card. You can hand the book over, then mark it as lent.", v);
    case "active":
      if (d.borrower_returned) {
        return mine
          ? t("You said the book is back. We asked {lender} to confirm.", v)
          : t("{borrower} says the book is back with you. If you have it, confirm to release the deposit.", v);
      }
      return mine
        ? t("The book is due back on {due}. Your card isn't charged when you return it.", v)
        : t("The book is due back on {due}. If it never comes back, you can report it here from {from}.", v);
    case "claimed":
      return mine
        ? t("{lender} says the book never came back. Your card will be charged {amount} on {chargeOn} unless you return it or tell us you already did.", v)
        : t("{borrower} has until {chargeOn} to return the book or answer. After that the card is charged and we order you a new copy.", v);
    case "disputed":
      return t("You two don't agree on whether the book came back. A person at Shelf is looking into it, and nothing is charged until then.");
    case "charging":
      return t("The deposit is being charged.");
    case "charged":
      return mine
        ? t("The book wasn't returned, so your card was charged {amount} for a new copy. If that's a mistake, write to hello@shelf.is.", v)
        : t("The deposit was charged. We'll order you a new copy and write to you to arrange delivery.");
    case "charge_failed":
      return t("The card was declined. A person at Shelf is following up.");
    case "released":
      if (d.damage_until) {
        return mine
          ? t("The book is back. {lender} can report serious damage until {until}. Your card is charged for that only if you agree.", v)
          : t("The book is back. If it came back badly damaged, you can report it here until {until}.", v);
      }
      return mine
        ? t("The book is back and your card can't be charged for it.")
        : t("The book is back and the deposit is released.");
    default:
      return t("There is no deposit on this loan any more.");
  }
}

function PhotoButton({ label, hint, busy, onPhoto, onError }) {
  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      onPhoto(await photoToSend(file));
    } catch {
      onError(t("That photo couldn't be opened. Please try another."));
    }
  };
  return (
    <div className="space-y-1">
      <label className="flex items-center justify-center gap-2 w-full min-touch rounded-md border border-input px-4 py-2 text-sm font-medium cursor-pointer hover:bg-accent focus-within:ring-1 focus-within:ring-ring">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Camera className="w-4 h-4" /> {label}</>}
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={choose} />
      </label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// The lender got the book back damaged: a photo, and a few words if they like.
function ReportDamage({ busy, onSend, onError }) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [text, setText] = useState("");
  if (!open) return <Button variant="outline" className="w-full min-touch" onClick={() => setOpen(true)}>{t("It came back damaged")}</Button>;
  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <p className="text-sm">{t("Normal wear doesn't count. Missing pages, water damage or a broken spine do.")}</p>
      {photo && <img src={`data:image/jpeg;base64,${photo}`} alt={t("The damage")} className="max-h-48 rounded-lg" />}
      <PhotoButton label={photo ? t("Choose another photo") : t("Add a photo of the damage")} onPhoto={setPhoto} onError={onError} />
      <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} aria-label={t("What happened to it?")} placeholder={t("What happened to it?")} />
      <Button className="w-full min-touch" disabled={busy || !photo} onClick={() => onSend(photo, text)}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Report the damage")}
      </Button>
      <p className="text-xs text-muted-foreground">{t("The borrower sees the photo and what you write, and has a week to answer. Their card pays for another copy only if they agree. Shelf doesn't judge the condition of books.")}</p>
    </div>
  );
}

// The book before the loan and the damage after it. The links work for an hour.
function Photos({ id }) {
  const [urls, setUrls] = useState(null);
  useEffect(() => {
    let gone = false;
    api.functions.invoke("depositAction", { deposit_id: id, action: "photos" })
      .then(({ data }) => { if (!gone) setUrls(data); })
      .catch((e) => console.error("Failed to load the photos", e));
    return () => { gone = true; };
  }, [id]);
  const shown = [[urls?.before, t("When it was lent")], [urls?.damage, t("The damage")]].filter(([url]) => url);
  return (
    <div className="grid grid-cols-2 gap-3">
      {shown.map(([url, label]) => (
        <a key={label} href={url} target="_blank" rel="noreferrer" className="space-y-1">
          <img src={url} alt={label} className="w-full h-40 rounded-lg object-cover" />
          <span className="block text-xs text-muted-foreground">{label}</span>
        </a>
      ))}
    </div>
  );
}

// /deposit/:id: the borrower saves a card or answers a claim, the lender follows it or
// reports the book as not returned, and an admin settles disputes.
export default function Deposit() {
  const { depositId } = useParams();
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("session_id");
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [answer, setAnswer] = useState("");
  const [photoCount, setPhotoCount] = useState(0); // so a replaced photo is loaded again

  useEffect(() => {
    (async () => {
      try {
        // Back from Stripe: don't wait for its webhook.
        if (sessionId) {
          await api.functions.invoke("depositAction", { deposit_id: depositId, action: "finish_card", session_id: sessionId }).catch((e) => console.error(e));
          setParams({}, { replace: true });
          return; // runs again without session_id
        }
        const res = await api.functions.invoke("getMyDeposits", { deposit_id: depositId });
        setData(res.data);
      } catch (e) {
        if (e?.status === 401) navigate(`/login?next=${encodeURIComponent(`/deposit/${depositId}`)}`, { replace: true });
        else setError(errorText(e));
      }
    })();
  }, [depositId, sessionId]);

  const d = data?.deposits?.[0];

  const act = async (action, ask, more) => {
    if (ask && !(await confirm({ ...ask, destructive: action === "claim" || action === "charge" }))) return;
    setBusy(action);
    setError(null);
    try {
      if (action === "confirm_return") {
        await api.functions.invoke("returnBook", { book_id: d.book_id });
        const res = await api.functions.invoke("getMyDeposits", { deposit_id: depositId });
        setData(res.data);
      } else {
        const res = await api.functions.invoke("depositAction", { deposit_id: depositId, action, ...more });
        if (res.data.url) {
          window.location.href = res.data.url;
          return;
        }
        // Actions answer without the cover, so keep the one we have.
        setData((prev) => ({ ...prev, deposits: [res.data.deposit] }));
        setBusy(null);
        return true;
      }
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(null);
  };

  const button = (action, label, { ask, ...props } = {}) => (
    <Button key={action} disabled={!!busy} onClick={() => act(action, ask)} className="w-full min-touch" {...props}>
      {busy === action ? <Loader2 className="w-4 h-4 animate-spin" /> : label}
    </Button>
  );

  if (!d) {
    return (
      <GroupShell>
        {error || data ? (
          <p className="text-center text-muted-foreground py-16">{error || t("Deposits aren't available here.")}</p>
        ) : (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        )}
      </GroupShell>
    );
  }

  const borrower = d.role === "borrower";
  const lender = d.role === "lender";
  const canReport = lender && d.status === "active" && d.claimable_from && d.claimable_from <= new Date().toISOString().slice(0, 10);

  return (
    <GroupShell backTo="/dashboard?tab=requests">
      <div className="max-w-md mx-auto rounded-2xl border border-border bg-card p-6 space-y-5">
        <div className="flex gap-4 items-center">
          {d.book_cover ? (
            <img src={d.book_cover} alt="" className="w-14 h-20 rounded object-cover shrink-0" />
          ) : (
            <div className="w-14 h-20 bg-accent rounded flex items-center justify-center text-2xl shrink-0">📖</div>
          )}
          <div className="min-w-0">
            <h1 className="font-fraunces text-xl font-medium leading-snug"><bdi>{d.book_title}</bdi></h1>
            {d.book_author && <p className="text-sm text-muted-foreground"><bdi>{d.book_author}</bdi></p>}
            <p className="text-sm mt-1">{t("Deposit: {amount}", { amount: d.amount_text })}</p>
          </div>
        </div>

        <p className="text-sm leading-relaxed">{story(d)}</p>

        {borrower && d.status === "requested" && (
          <>
            <p className="flex gap-2 text-sm rounded-xl bg-accent/50 p-3">
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
              <span>{t("Nothing is charged now. Your card is only charged if the book never comes back, and we'll warn you a week before.")}{d.covers_damage && <> {t("If it comes back badly damaged, the lender can ask you to pay for another copy. Your card is charged for that only if you agree.")}</>}</span>
            </p>
            <div className="space-y-2">
              {data.saved_card && button("use_saved_card", t("Use {card}", { card: cardName(data.saved_card) }))}
              {button("start_card", data.saved_card ? t("Use another card") : <><CreditCard className="w-4 h-4 me-2" />{t("Save a card")}</>, data.saved_card ? { variant: "outline" } : {})}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("By saving a card you agree that Shelf may charge it {amount} if this book isn't returned. Stripe keeps the card; {lender} never sees it.", { amount: d.amount_text, lender: d.lender_name || t("The owner") })}
            </p>
          </>
        )}

        {borrower && d.card && ["saved", "active", "claimed"].includes(d.status) && (
          <p className="text-xs text-muted-foreground" dir="ltr">{cardName(d.card)}</p>
        )}

        {borrower && ((d.status === "active" && !d.borrower_returned) || (d.status === "claimed" && !d.damage)) && button("returned", t("I returned the book"))}

        {lender && d.status === "active" && button("confirm_return", t("I have the book back"), d.borrower_returned ? {} : { variant: "outline" })}
        {lender && !d.damage && ["claimed", "disputed", "charge_failed"].includes(d.status) && button("confirm_return", t("I have the book back"))}
        {canReport && button("claim", t("The book never came back"), {
          variant: "outline",
          ask: {
            title: t("Report this book as not returned?"),
            description: t("{borrower} gets a week to return it or answer. After that the deposit is charged and we order you a new copy.", { borrower: d.borrower_name || t("the borrower") }),
            confirmText: t("Report it"),
          },
        })}
        {lender && ["requested", "saved"].includes(d.status) && button("cancel", t("Lend without a deposit"), { variant: "outline", ask: { title: t("Lend without a deposit?"), confirmText: t("Lend without a deposit") } })}

        {d.damage_note && <p className="text-sm rounded-xl bg-accent/50 p-3"><bdi>{d.damage_note}</bdi></p>}
        {d.damage_answer && <p className="text-sm rounded-xl bg-accent/50 p-3"><span className="text-muted-foreground">{t("The borrower's answer:")}</span> <bdi>{d.damage_answer}</bdi></p>}
        {d.has_photos && <Photos key={`${d.status}${d.has_before_photo}${photoCount}`} id={depositId} />}

        {lender && d.covers_damage && ["saved", "active"].includes(d.status) && (
          <PhotoButton label={d.has_before_photo ? t("Replace the photo of the book") : t("Add a photo of the book as it is now")} hint={t("It gives you something to compare if the book comes back damaged.")}
            busy={busy === "before_photo"} onError={setError} onPhoto={async (photo) => { if (await act("before_photo", null, { photo: { data: photo } })) setPhotoCount((n) => n + 1); }} />
        )}
        {lender && d.can_report_damage && <ReportDamage busy={busy === "damage"} onError={setError} onSend={(photo, text) => act("damage", null, { photo: { data: photo }, text })} />}
        {lender && d.damage && ["claimed", "charge_failed"].includes(d.status) && button("withdraw", t("Take back the report"), { variant: "outline", ask: { title: t("Take back the report?"), confirmText: t("Take back the report") } })}
        {borrower && d.damage && d.status === "claimed" && (
          <div className="space-y-3">
            {button("agree", t("Pay {amount} for another copy", { amount: d.amount_text }), { ask: { title: t("Pay {amount} for another copy?", { amount: d.amount_text }), description: t("Your saved card is charged now."), confirmText: t("Pay {amount}", { amount: d.amount_text }) } })}
            <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={500} rows={3} aria-label={t("Your answer")} placeholder={t("What was the book like when you gave it back?")} />
            <Button variant="outline" disabled={!!busy} onClick={() => act("disagree", null, { text: answer })} className="w-full min-touch">
              {busy === "disagree" ? <Loader2 className="w-4 h-4 animate-spin" /> : t("I disagree")}
            </Button>
          </div>
        )}

        {d.role === "admin" && ["disputed", "charge_failed"].includes(d.status) && (
          <div className="flex gap-2">
            {button("charge", t("Charge {amount}", { amount: d.amount_text }), { ask: { title: t("Charge this deposit?"), confirmText: t("Charge {amount}", { amount: d.amount_text }) } })}
            {button("release", t("Release"), { variant: "outline" })}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </GroupShell>
  );
}
