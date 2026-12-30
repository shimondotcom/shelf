import { useEffect, useState } from "react";
import { ArrowLeft, Camera, Flag, LocateFixed, Loader2, Search, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/AuthContext";
import { photoSpot, whereAmI } from "@/lib/photoPlace";
import { photoToSend } from "@/lib/squarePhoto";
import { cn } from "@/lib/utils";
import { lang, t } from "@/i18n";

// What anyone signed in can do for the map of street bookcases: add a photo, add a bookshelf
// anywhere, or say that one should come off. functions/reportBookcase.ts has the rest.

const signIn = (path) => api.auth.redirectToLogin(window.location.origin + path);
const send = async (body) => (await api.functions.invoke("reportBookcase", { ...body, lang })).data;

// A picked photo: { data, at }, at being where it was taken when the photo says so.
async function readPhoto(file) {
  const [data, at] = await Promise.all([photoToSend(file), photoSpot(file)]);
  return { data, at };
}

function PhotoButton({ children, onPhoto, onError, variant = "outline", className }) {
  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onError("");
    try { onPhoto(await readPhoto(file)); } catch { onError(t("That photo couldn't be opened. Please try another.")); }
  };
  return (
    <Button asChild variant={variant} className={cn("gap-2 cursor-pointer focus-within:ring-2 focus-within:ring-ring", className)}>
      <label><Camera className="w-4 h-4" />{children}<input type="file" accept="image/*" className="sr-only" onChange={choose} /></label>
    </Button>
  );
}

const Preview = ({ photo, onRemove }) => (
  <div className="relative w-fit">
    <img src={`data:image/jpeg;base64,${photo.data}`} alt="" className="max-h-52 rounded-xl" />
    {onRemove && <button type="button" onClick={onRemove} aria-label={t("Remove photo")} className="absolute top-2 end-2 rounded-full bg-black/60 p-1.5 text-white"><X className="w-4 h-4" /></button>}
  </div>
);

const Problem = ({ children }) => (children ? <p role="alert" className="text-sm text-destructive">{children}</p> : null);

// A photo that can't be used: what's wrong with this one, and what would be great instead.
const Refused = ({ answer }) => (
  <div role="alert" className="rounded-xl bg-accent px-4 py-3 text-sm space-y-1.5">
    <p className="font-medium">{t("This photo doesn't work for the map")}</p>
    {answer.why === "unsuitable" ? <p>{t("Shelf is for all ages, so we can't show it.")}</p> : answer.tell && <p dir="auto">{answer.tell}</p>}
    <p>{t("What we're looking for: the whole bookshelf from a few steps away, in good light, with a bit of the street around it so people can recognize the spot.")}</p>
  </div>
);

const Checking = () => <><Loader2 className="w-4 h-4 animate-spin" />{t("Checking the photo…")}</>;
const FACES = () => t("We check every photo before it goes on the map, and blur people's faces. Your phone may ask for your location, only to confirm that the photo was taken there.");

function AddPhoto({ bookcase, onChanged }) {
  const { user } = useAuth();
  const [photo, setPhoto] = useState(null);
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = (next) => { setAnswer(null); setPhoto(next); };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await send({ kind: "photo", bookcase_id: bookcase.id, photo: photo.data, at: photo.at || await whereAmI() });
      setAnswer(data);
      if (data.status === "approved") onChanged(data.bookcase);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  if (!user) return <Button variant="outline" className="gap-2" onClick={() => signIn(`/bookcases/${bookcase.id}`)}><Camera className="w-4 h-4" />{t("Add a photo")}</Button>;
  return (
    <>
      <PhotoButton onPhoto={pick} onError={setError}>{t("Add a photo")}</PhotoButton>
      {!photo && <Problem>{error}</Problem>}
      <Dialog open={!!photo} onOpenChange={(open) => { if (!open && !busy) setPhoto(null); }}>
        <DialogContent className="max-w-md max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{answer && answer.status !== "declined" ? t("Thank you!") : t("Add a photo")}</DialogTitle>
            <DialogDescription className={answer ? "sr-only" : undefined}>{FACES()}</DialogDescription>
          </DialogHeader>
          {photo && (!answer || answer.status === "declined") && <Preview photo={photo} />}
          {answer?.status === "approved" && <p>{t("Your photo is on the map.")}</p>}
          {answer?.status === "waiting" && <p>{t("We couldn't confirm it automatically, so a person will look at it before it goes on the map.")}</p>}
          {answer?.status === "declined" && <Refused answer={answer} />}
          <Problem>{error}</Problem>
          {!answer && <Button onClick={submit} disabled={busy} className="gap-2">{busy ? <Checking /> : t("Send the photo")}</Button>}
          {answer?.status === "declined" && <PhotoButton variant="default" onPhoto={pick} onError={setError}>{t("Try another photo")}</PhotoButton>}
          {answer && answer.status !== "declined" && <Button onClick={() => setPhoto(null)}>{t("Done")}</Button>}
        </DialogContent>
      </Dialog>
    </>
  );
}

const REASONS = [
  ["gone", t("It's gone")],
  ["wrong_place", t("It's in the wrong place on the map")],
  ["not_public", t("It isn't open to everyone")],
  ["other", t("Something else")],
];

function Report({ bookcase, onChanged }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // These two say nothing without a few words.
  const missing = !reason || (["other", "wrong_place"].includes(reason) && !note.trim());

  const start = () => {
    if (!user) { signIn(`/bookcases/${bookcase.id}`); return; }
    setReason(""); setNote(""); setPhoto(null); setAnswer(null); setError("");
    setOpen(true);
  };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try { setAnswer(await send({ kind: "gone", bookcase_id: bookcase.id, reason, note, photo: photo?.data, at: photo?.at })); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const close = () => {
    if (busy) return;
    setOpen(false);
    if (answer?.status === "approved") onChanged(answer.bookcase);
  };

  return (
    <>
      <Button variant="ghost" className="gap-2 text-muted-foreground" onClick={start}><Flag className="w-4 h-4" />{t("Report a problem")}</Button>
      <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogContent className="max-w-md max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{answer ? t("Thank you!") : t("Should this bookshelf come off the map?")}</DialogTitle>
            <DialogDescription>{!answer ? t("Tell us why. A person checks it before anything changes.") : answer.status === "approved" ? t("It's off the map.") : t("We'll check it, and take it off the map if it's gone.")}</DialogDescription>
          </DialogHeader>
          {answer ? <Button onClick={close}>{t("Done")}</Button> : (
            <form onSubmit={submit} className="space-y-4">
              <fieldset className="space-y-1">
                <legend className="sr-only">{t("Reason")}</legend>
                {REASONS.map(([value, label]) => (
                  <label key={value} className="flex items-center gap-3 min-h-11 cursor-pointer">
                    <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="w-4 h-4 accent-primary" />{label}
                  </label>
                ))}
              </fieldset>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={3} dir="auto" aria-label={t("Tell us more")} placeholder={t("Tell us more")} />
              {photo ? <Preview photo={photo} onRemove={() => setPhoto(null)} /> : <PhotoButton onPhoto={setPhoto} onError={setError}>{t("Add a photo of the spot (optional)")}</PhotoButton>}
              <Problem>{error}</Problem>
              <Button type="submit" className="w-full gap-2" disabled={busy || missing}>{busy && <Loader2 className="w-4 h-4 animate-spin" />}{t("Send")}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// The two buttons on an open bookcase. onChanged gets it as it is now.
export const BookcaseTools = (props) => <><AddPhoto {...props} /><Report {...props} /></>;

export const startAdding = (user, open) => (user ? open() : signIn("/bookcases?add=1"));

// Close enough to put the pin on the right corner.
const STREET = 15;

// "Add a bookshelf", next to the map: the pin stays in the middle and the map moves under it.
// view: { lat, lng, zoom } of the map's middle, null without a map. onGo moves the map.
// full: on a phone it has the whole screen, like an app, in two steps: the place, then the rest (Shimon,
// 30 December 2026: "it needs more real estate"). cityAt: the city of the nearest bookcase, to start with.
export function AddBookshelf({ view, full = false, cityAt = () => "", onGo, onFind, onClose, onAdded }) {
  const [step, setStep] = useState("place");
  const [where, setWhere] = useState("");
  const [finding, setFinding] = useState(false);
  const [me, setMe] = useState(null);
  const [locating, setLocating] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const spot = view || me;
  const close = view ? view.zoom >= STREET : !!me;
  useEffect(() => { setError(""); }, [close]);

  const find = async (e) => {
    e.preventDefault();
    if (!where.trim()) return;
    setFinding(true);
    setError(await onFind(where) ? "" : t("We couldn't find that place."));
    setFinding(false);
  };
  const here = async () => {
    setLocating(true);
    const found = await whereAmI();
    setLocating(false);
    if (!found) { setError(t("We couldn't get your location. Search for your city or street instead.")); return; }
    setMe(found);
    onGo({ ...found, zoom: 18 });
  };
  const choose = (next) => {
    setPhoto(next);
    setAnswer(null);
    // The photo knows where it is, but on a phone the map is out of sight by now and the pin already set.
    if (next.at && !(full && view)) onGo({ ...next.at, zoom: 18 });
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!close) { setError(view ? t("Zoom in until you see the street, and put the pin on the bookshelf.") : t("Tap “I'm next to it” first.")); return; }
    setBusy(true);
    setError("");
    try {
      const data = await send({ kind: "new", place: { address, city, lat: spot.lat, lng: spot.lng }, photo: photo?.data, at: photo && (photo.at || me || await whereAmI()) });
      if (data.status === "approved") { onAdded(data.bookcase); return; }
      setAnswer(data);
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  const done = answer && answer.status !== "declined";
  const title = done ? t("Thank you!") : t("Add a bookshelf");
  const search = (
    <form role="search" onSubmit={find} className={cn("relative flex-1 min-w-0", full && "rounded-full shadow-md")}>
      <Input value={where} onChange={(e) => setWhere(e.target.value)} placeholder={t("City or street")} aria-label={t("City or street")} enterKeyHint="search" className={cn("pe-11", full && "h-11 ps-4 rounded-full bg-card border-transparent")} />
      <button type="submit" disabled={finding} aria-label={t("Search")} className="absolute end-0 top-0 h-full px-3 text-muted-foreground">{finding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}</button>
    </form>
  );
  const nextToIt = (className) => (
    <Button type="button" variant="outline" className={cn("gap-2 shrink-0 h-auto", className)} onClick={here} disabled={locating}>
      {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}{t("I'm next to it")}
    </Button>
  );
  const iconButton = "min-touch w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const next = () => {
    if (!close) { setError(t("Zoom in until you see the street, and put the pin on the bookshelf.")); return; }
    setError("");
    if (!city) setCity(cityAt(view));
    setStep("details");
  };

  // On a phone the map is behind this, on the whole screen, with the pin in its middle.
  if (full && view && step === "place" && !done) {
    return (
      <>
        <div className="absolute inset-x-0 top-0 z-10 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] flex gap-2">
          <button type="button" autoFocus onClick={onClose} aria-label={t("Close")} className={cn(iconButton, "bg-card shadow-md")}><X className="w-5 h-5" /></button>
          {search}
        </div>
        <section className="absolute inset-x-0 bottom-0 z-10 rounded-t-2xl bg-background shadow-[0_-4px_16px_rgb(0_0_0/0.14)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{t("Move the map until the pin is on the bookshelf")}</p>
          </div>
          <Problem>{error}</Problem>
          <div className="grid grid-cols-2 gap-2">{nextToIt("h-12")}<Button className="h-12" onClick={next}>{t("Next")}</Button></div>
        </section>
      </>
    );
  }

  return (
    <div className={cn("flex-1 min-h-0 overflow-y-auto p-4 space-y-5 safe-bottom", full && "absolute inset-0 z-10 bg-background pt-[calc(1rem+env(safe-area-inset-top))]")}>
      <div className="flex items-center justify-between gap-3">
        {full && view && !done && <button type="button" onClick={() => { setError(""); setStep("place"); }} aria-label={t("Back")} className={cn(iconButton, "-ms-2")}><ArrowLeft className="w-5 h-5 rtl:rotate-180" /></button>}
        <h2 className="flex-1 text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t("Close")} className="min-touch -me-2 flex items-center justify-center text-muted-foreground"><X className="w-5 h-5" /></button>
      </div>
      {done ? (
        <>
          <p>{answer.status === "exists" ? t("This one is on the map already.") : t("We couldn't confirm it automatically, so a person will look at it before it goes on the map.")}</p>
          <Button className={cn(full && "w-full h-12")} onClick={() => (answer.status === "exists" ? onAdded(answer.bookcase) : onClose())}>{answer.status === "exists" ? t("Show it") : t("Done")}</Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("Any shelf or box where people can take and leave books, anywhere in the world.")}</p>
          {!(full && view) && (
            <div className="space-y-2">
              <p className="font-medium text-sm">{view ? t("Move the map until the pin is on the bookshelf") : t("Stand next to the bookshelf and tap the button")}</p>
              <div className="flex gap-2">{view && search}{nextToIt()}</div>
            </div>
          )}
          <form onSubmit={submit} className="space-y-5">
            <div className={cn("space-y-2", full && "[&_input]:h-12")}>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={80} required dir="auto" placeholder={t("Street and number, or the name of the place")} aria-label={t("Street and number, or the name of the place")} />
              <Input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} required dir="auto" placeholder={t("City")} aria-label={t("City")} />
            </div>
            <div className="space-y-2">
              {photo && <Preview photo={photo} onRemove={() => { setPhoto(null); setAnswer(null); }} />}
              {answer?.status === "declined" && <Refused answer={answer} />}
              {(!photo || answer) && <PhotoButton onPhoto={choose} onError={setError} className={cn(full && "w-full h-32 flex-col rounded-2xl border-2 border-dashed [&_svg]:!size-7")}>{answer ? t("Try another photo") : t("Add a photo")}</PhotoButton>}
              <p className="text-xs text-muted-foreground">{photo ? FACES() : t("With a photo it can go on the map right away. Without one, a person checks it first.")}</p>
            </div>
            <Problem>{error}</Problem>
            {!answer && <Button type="submit" className={cn("w-full gap-2", full && "h-12")} disabled={busy}>{busy ? (photo ? <Checking /> : <Loader2 className="w-4 h-4 animate-spin" />) : t("Add it to the map")}</Button>}
          </form>
        </>
      )}
    </div>
  );
}
