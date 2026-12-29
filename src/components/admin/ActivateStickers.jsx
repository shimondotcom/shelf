// /admin/stickers — for someone standing at a street bookcase with a pack of new stickers: choose the
// bookcase once, then scan sticker, book, sticker, book. Each book is then on its sticker's page, at
// that bookcase (functions/activateSticker.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Camera, Check, ChevronLeft, CloudOff, Loader2, MapPin, QrCode, ScanBarcode, Undo2 } from "lucide-react";
import { api, supabase } from "@/api/client";
import LiveScanner from "@/components/admin/LiveScanner";
import BookCover from "@/components/stickers/BookCover";
import ChooseBookcase from "@/components/stickers/ChooseBookcase";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import { bookcaseName, bookcasePlace } from "@/lib/bookcases";
import { change, loadQueue, readScan, saveQueue, sendWaiting } from "@/lib/stickerQueue";
import { cn } from "@/lib/utils";
import { lang, t, tn } from "@/i18n";

const RETRY = 15000;

let sound;
function beep(ok = true) {
  navigator.vibrate?.(ok ? 60 : [60, 60, 60]);
  try {
    sound ||= new AudioContext();
    const tone = sound.createOscillator(), volume = sound.createGain();
    tone.frequency.value = ok ? 880 : 220;
    volume.gain.value = 0.08;
    tone.connect(volume).connect(sound.destination);
    tone.start();
    tone.stop(sound.currentTime + 0.09);
  } catch { /* no sound, then */ }
}

export default function ActivateStickers() {
  const { user, isLoadingAuth } = useAuth();
  useEffect(() => { if (!isLoadingAuth && !user) api.auth.redirectToLogin(window.location.href); }, [user, isLoadingAuth]);
  if (isLoadingAuth || !user) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-7 h-7 animate-spin text-muted-foreground" /></div>;
  return user.role === "admin" ? <Activate /> : <p className="py-24 text-center">{t("Admin only")}</p>;
}

function Activate() {
  const [{ place, items }, setQueue] = useState(() => loadQueue(localStorage));
  const [choosing, setChoosing] = useState(!place);
  const [sticker, setSticker] = useState("");
  const [book, setBook] = useState(null); // { isbn } scanned before its sticker
  const [typing, setTyping] = useState(false);
  const [note, setNote] = useState("");
  const [offline, setOffline] = useState(false);
  const sending = useRef(false);
  const latest = useRef(items);
  latest.current = items;

  useEffect(() => saveQueue(localStorage, { place, items }), [place, items]);
  const update = useCallback((id, data) => setQueue((q) => ({ ...q, items: change(q.items, id, data) })), []);
  const remove = (id) => setQueue((q) => ({ ...q, items: q.items.filter((i) => i.id !== id) }));

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    const through = await sendWaiting(latest.current,
      async ({ id, code, bookcase_id, isbn, title, author, cover_image, at, replace }) =>
        (await api.functions.invoke("activateSticker", { scan_id: id, code, bookcase_id, isbn, title, author, cover_image, at, replace })).data,
      update);
    setOffline(!through);
    sending.current = false;
  }, [update]);

  const waiting = items.filter((i) => i.status === "waiting").length;
  useEffect(() => { if (waiting && !offline) send(); }, [waiting, offline, send]);
  useEffect(() => {
    const timer = setInterval(() => latest.current.some((i) => i.status === "waiting") && send(), RETRY);
    window.addEventListener("online", send);
    return () => { clearInterval(timer); window.removeEventListener("online", send); };
  }, [send]);

  // Whichever came first waits for the other.
  const pair = (code, found) => {
    const item = { id: crypto.randomUUID(), code, bookcase_id: place.id, place: bookcaseName(place, lang), at: new Date().toISOString(), title: "", author: "", isbn: "", ...found, status: "waiting" };
    setQueue((q) => ({ ...q, items: [item, ...q.items] }));
    setSticker("");
    setBook(null);
    setTyping(false);
    setNote("");
  };
  const scanned = (text) => {
    if (typing || choosing) return;
    const read = readScan(text);
    if (!read) return; // some other code on the shelf
    if (read.code) {
      if (items.some((i) => i.code === read.code && i.status !== "unknown")) { beep(false); setNote(t("You've already done this sticker.")); return; }
      beep();
      setNote("");
      if (book) pair(read.code, book); else setSticker(read.code);
    } else {
      // The barcode of the book just done can still be in view.
      if (!sticker && items[0]?.isbn === read.isbn) return;
      beep();
      setNote("");
      if (sticker) pair(sticker, read); else setBook(read);
    }
  };

  const undo = async (item) => {
    if (item.status !== "saved") { remove(item.id); return; }
    update(item.id, { busy: true });
    try {
      await api.functions.invoke("activateSticker", { action: "undo", code: item.code, scan_id: item.id });
      remove(item.id);
    } catch {
      update(item.id, { busy: false });
      setNote(t("That couldn't be undone. Check your signal and try again."));
    }
  };

  const here = items.filter((i) => i.bookcase_id === place?.id && ["saved", "waiting"].includes(i.status)).length;
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-md mx-auto px-3 h-14 flex items-center gap-1">
          <Button variant="ghost" size="icon" asChild><Link to="/admin" aria-label={t("Admin")}><ChevronLeft className="w-5 h-5 rtl:rotate-180" /></Link></Button>
          <h1 className="font-fraunces text-xl font-semibold">{t("Activate stickers")}</h1>
        </div>
      </nav>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        <button type="button" onClick={() => setChoosing(true)} className="w-full flex items-center gap-3 text-start rounded-xl border border-border bg-card px-4 py-3">
          <MapPin className="w-5 h-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium truncate">{place ? <bdi>{bookcaseName(place, lang) || t("Street bookcase")}</bdi> : t("Choose the bookcase")}</span>
            {place && <span className="block text-sm text-muted-foreground truncate"><bdi>{bookcasePlace(place, lang)}</bdi></span>}
          </span>
          {place && <span className="text-sm text-primary shrink-0">{t("Change")}</span>}
        </button>

        {place && !choosing && (
          <>
            <LiveScanner onScan={scanned} />
            <div className="grid grid-cols-2 gap-2" role="status">
              <Step icon={QrCode} done={!!sticker} now={!sticker} label={sticker || t("Scan the sticker")} />
              <Step icon={ScanBarcode} done={!!book} now={!!sticker} label={book?.isbn || t("Scan the book's barcode")} />
            </div>
            {note && <p role="alert" className="text-sm text-destructive">{note}</p>}
            {(sticker || book) && (
              <div className="flex gap-2">
                {sticker && <Button variant="outline" className="flex-1 h-11" onClick={() => setTyping(true)}>{t("No barcode?")}</Button>}
                <Button variant="ghost" className="h-11 text-muted-foreground" onClick={() => { setSticker(""); setBook(null); }}>{t("Cancel")}</Button>
              </div>
            )}
          </>
        )}

        {items.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-medium">{tn(here, "{count} book at this bookcase", "{count} books at this bookcase")}</h2>
              {waiting > 0 && offline
                ? <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><CloudOff className="w-4 h-4" /> {t("{count} waiting for a signal", { count: waiting })}</span>
                : waiting === 0 && <button type="button" onClick={() => setQueue((q) => ({ ...q, items: q.items.filter((i) => i.status !== "saved") }))} className="text-sm text-muted-foreground underline underline-offset-2 py-1">{t("Clear the list")}</button>}
            </div>
            <ul className="divide-y divide-border">
              {items.map((item) => <Item key={item.id} item={item} here={item.bookcase_id === place?.id} sending={!offline} onUndo={() => undo(item)} onFix={(data) => update(item.id, { ...data, status: "waiting" })} />)}
            </ul>
          </section>
        )}
      </main>

      {choosing && (
        <ChooseBookcase
          title={t("Which bookcase are you at?")}
          onChoose={(_id, chosen) => { setQueue((q) => ({ ...q, place: chosen })); setChoosing(false); }}
          onClose={() => setChoosing(false)}
        />
      )}
      {typing && <TypeBook onAdd={(found) => pair(sticker, found)} onClose={() => setTyping(false)} />}
    </div>
  );
}

const Step = ({ icon: Icon, done, now, label }) => (
  <div className={cn("flex items-center gap-2 rounded-xl border px-3 h-14 text-sm leading-tight", done ? "border-primary bg-accent text-accent-foreground" : now ? "border-primary font-medium" : "border-border text-muted-foreground")}>
    {done ? <Check className="w-5 h-5 shrink-0 text-primary" /> : <Icon className="w-5 h-5 shrink-0" />} <span className="min-w-0 break-words">{label}</span>
  </div>
);

const PROBLEM = {
  unknown: () => t("Shelf doesn't know this sticker."),
  no_book: () => t("No book found for this barcode. What's the title?"),
  used: (item) => t("This sticker is already on \"{title}\".", { title: item.used_for }),
  failed: () => t("This one couldn't be saved."),
};

function Item({ item, here, sending, onUndo, onFix }) {
  const [title, setTitle] = useState("");
  const problem = PROBLEM[item.status]?.(item);
  return (
    <li className="py-3 space-y-2">
      <div className="flex items-center gap-3">
        <BookCover url={item.cover_image} className="w-10 rounded" />
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-tight line-clamp-2"><bdi>{item.title || item.isbn}</bdi></p>
          <p className="text-sm text-muted-foreground truncate"><bdi>{[item.author, !here && item.place].filter(Boolean).join(" · ") || item.code}</bdi></p>
        </div>
        {item.status === "saved" ? <Check className="w-5 h-5 shrink-0 text-primary" aria-label={t("Saved")} />
          : problem ? <AlertCircle className="w-5 h-5 shrink-0 text-destructive" />
            : <Loader2 className="w-4 h-4 shrink-0 animate-spin text-muted-foreground" aria-label={t("Saving…")} />}
        <Button variant="ghost" size="icon" className="shrink-0" disabled={item.busy || (sending && item.status === "waiting")} onClick={onUndo} aria-label={problem ? t("Remove") : t("Undo")}><Undo2 className="w-4 h-4" /></Button>
      </div>
      {problem && <p className="text-sm text-destructive">{problem}</p>}
      {item.status === "no_book" && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim().length > 1) onFix({ title: title.trim() }); }}>
          <Input dir={title ? "auto" : undefined} className="h-11 text-base" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t("Title")} />
          <Button type="submit" className="h-11" disabled={title.trim().length < 2}>{t("Save")}</Button>
        </form>
      )}
      {item.status === "used" && <Button variant="outline" className="h-10" onClick={() => onFix({ replace: true })}>{t("Use it for this book")}</Button>}
      {item.status === "failed" && <Button variant="outline" className="h-10" onClick={() => onFix({})}>{t("Try again")}</Button>}
    </li>
  );
}

// For old books: a photo of the cover fills in the title, or it's typed.
function TypeBook({ onAdd, onClose }) {
  const [found, setFound] = useState({ title: "", author: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const photo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const path = `uploads/${session.user.id}/${crypto.randomUUID()}.jpg`;
      const { error: failed } = await supabase.storage.from("covers").upload(path, file, { contentType: file.type || "image/jpeg" });
      if (failed) throw failed;
      const res = await fetch("/api/agent/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ image_path: path }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const [r] = (await res.json()).results || [];
      const book = r?.found ? r : r?.query;
      if (book?.title) setFound({ title: book.title, author: book.author || "", isbn: (r.found && r.isbn) || "", cover_image: r.cover_image || "" });
      else setError(t("We couldn't read that cover. Type the title instead."));
    } catch (err) {
      console.error("cover", err);
      setError(t("The photo didn't go through. Type the title instead."));
    } finally { setBusy(false); }
  };

  // What was typed over a photo's guess is another book, so its number no longer counts.
  const type = (field) => (e) => setFound((f) => ({ ...f, [field]: e.target.value, isbn: "" }));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-w-md p-4 sm:p-6 max-sm:rounded-xl max-sm:w-[calc(100%-1.5rem)]">
        <DialogHeader><DialogTitle className="text-start pe-8">{t("Which book is this?")}</DialogTitle></DialogHeader>
        <Button variant="outline" className="h-12 gap-2" disabled={busy} asChild>
          <label>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} {busy ? t("Reading the cover…") : t("Photograph the cover")}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={photo} />
          </label>
        </Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (found.title.trim().length > 1) onAdd({ ...found, title: found.title.trim(), author: found.author.trim() }); }}>
          <div className="flex gap-3">
            {found.cover_image && <BookCover url={found.cover_image} className="w-16 rounded" />}
            <div className="flex-1 space-y-2">
              <Input dir={found.title ? "auto" : undefined} className="h-11 text-base" maxLength={150} value={found.title} onChange={type("title")} placeholder={t("Title")} aria-label={t("Title")} />
              <Input dir={found.author ? "auto" : undefined} className="h-11 text-base" maxLength={100} value={found.author} onChange={type("author")} placeholder={t("Author")} aria-label={t("Author")} />
            </div>
          </div>
          <Button type="submit" className="w-full h-12" disabled={busy || found.title.trim().length < 2}>{t("Add this book")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
