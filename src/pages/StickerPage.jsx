// /b/:code — the QR sticker inside a book that travels between street bookcases. Printed on the
// stickers, so this address must always work. Nobody needs an account, and the page never says
// who had the book, only where it was (functions/shared/stickers.ts).
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, HandHeart, Loader2, MapPin, MessageCircle, Plus } from "lucide-react";
import { api } from "@/api/client";
import { LogoMark } from "@/components/brand/Logo";
import LanguageToggle from "@/components/LanguageToggle";
import BookCover from "@/components/stickers/BookCover";
import ChooseBookcase from "@/components/stickers/ChooseBookcase";
import NameBook from "@/components/stickers/NameBook";
import ShelfVideo from "@/components/landing/ShelfVideo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { bookcaseName } from "@/lib/bookcases";
import { deweyStickerUrl } from "@/lib/dewey";
import { lang, locale, t, tn, tServer } from "@/i18n";

const dateOf = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
const call = async (code, action, rest) => (await api.functions.invoke("bookSticker", { code, action, ...rest })).data;

// A reload in the same tab isn't another scan.
function firstLook(code) {
  try {
    const key = `shelf_sticker_${code}`;
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch { /* private browsing */ }
  return true;
}

export default function StickerPage() {
  const code = String(useParams().code || "").toUpperCase();
  const [sticker, setSticker] = useState(undefined); // null: no such sticker
  const [failed, setFailed] = useState(false);
  const [naming, setNaming] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [done, setDone] = useState(""); // taken, left
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let open = true;
    call(code, "open", { count: firstLook(code) })
      .then((data) => { if (open) setSticker(data.sticker); })
      .catch((e) => { console.error("sticker", e); if (open) setFailed(true); });
    return () => { open = false; };
  }, [code]);

  const name = async (book) => {
    const data = await call(code, "name", book);
    setSticker(data.sticker);
    setNaming(false);
  };
  const take = async () => {
    setBusy(true);
    setError("");
    try {
      setSticker((await call(code, "taken")).sticker);
      setDone("taken");
    } catch (e) {
      setError(tServer(e?.message) || t("Something went wrong. Please try again."));
    } finally { setBusy(false); }
  };
  const leave = async (bookcase_id) => {
    setSticker((await call(code, "left", { bookcase_id })).sticker);
    setChoosing(false);
    setDone("left");
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-md mx-auto px-4 h-14 flex items-center gap-2">
          <Link to="/" className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          </Link>
          <LanguageToggle className="ms-auto" />
        </div>
      </nav>

      <main className="max-w-md mx-auto px-4 py-7 space-y-7">
        {failed ? <Note>{t("Something went wrong. Please try again.")}</Note>
          : sticker === undefined ? <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 animate-spin text-muted-foreground" /></div>
          : sticker === null ? <Note>{t("We don't know this sticker. Check the code printed under the QR code.")}</Note>
          : naming ? (
            <>
              <header className="space-y-2">
                <h1 className="text-3xl font-medium leading-tight">{t("Which book is this?")}</h1>
                <p className="text-muted-foreground">{t("Tell us once, and everyone who finds it can see where it's been.")}</p>
              </header>
              <NameBook code={code} onName={name} onSkip={() => setNaming(false)} skipLabel={t("Cancel")} />
            </>
          ) : (
            <>
              <Book sticker={sticker} onFix={() => setNaming(true)} />
              {done ? <Thanks done={done} sticker={sticker} /> : (
                <div className="space-y-2.5">
                  <Actions state={sticker.state} busy={busy} onTake={take} onLeave={() => setChoosing(true)} />
                  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  <p className="text-sm text-muted-foreground text-center pt-1">{t("It's free. Read it, then pass it on.")}</p>
                </div>
              )}
              <Journey sticker={sticker} />
              <AboutShelf sticker={sticker} />
              <Button variant="outline" className="w-full h-11 gap-2" asChild>
                <Link to="/bookcases"><MapPin className="w-4 h-4" /> {t("Find street bookcases")}</Link>
              </Button>
            </>
          )}
      </main>
      {choosing && <ChooseBookcase onChoose={leave} onClose={() => setChoosing(false)} />}
    </div>
  );
}

const Note = ({ children }) => <p className="py-20 text-center text-muted-foreground max-w-xs mx-auto">{children}</p>;

function Book({ sticker: { book, stops }, onFix }) {
  return (
    <header className="flex gap-4 items-center">
      <BookCover url={book?.cover_image} className="w-28 rounded-lg shadow-md" />
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-2xl font-medium leading-tight break-words">{book ? <bdi>{book.title}</bdi> : t("A travelling book")}</h1>
        {book?.author && <p className="text-muted-foreground"><bdi>{book.author}</bdi></p>}
        <p className="font-medium text-primary">{t("A free public book")}</p>
        {stops > 0 && <p className="text-sm text-muted-foreground">{tn(stops, "{count} stop so far", "{count} stops so far")}</p>}
        <button type="button" onClick={onFix} className="text-sm text-muted-foreground underline underline-offset-2 py-1">
          {book ? t("Not this book?") : t("Which book is this?")}
        </button>
      </div>
    </header>
  );
}

// The likelier one first: a book at a bookcase gets taken, a book at home gets left.
function Actions({ state, busy, onTake, onLeave }) {
  const withReader = state === "taken";
  const take = (
    <Button key="take" size="lg" variant={withReader ? "outline" : "default"} className="w-full h-auto min-h-14 whitespace-normal gap-2 text-base" disabled={busy} onClick={onTake}>
      {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <HandHeart className="w-5 h-5" />} {withReader ? t("I have it now") : t("I took it")}
    </Button>
  );
  const leave = (
    <Button key="leave" size="lg" variant={withReader ? "default" : "outline"} className="w-full h-auto min-h-14 whitespace-normal gap-2 text-base" disabled={busy} onClick={onLeave}>
      <MapPin className="w-5 h-5" /> {t("I left it at a bookcase")}
    </Button>
  );
  return withReader ? [leave, take] : [take, leave];
}

function Thanks({ done, sticker }) {
  const { isAuthenticated } = useAuth();
  return (
    <section className="rounded-2xl bg-accent text-accent-foreground p-5 space-y-3" role="status">
      <h2 className="text-xl font-medium">{done === "taken" ? t("Enjoy the book!") : t("Thank you for passing it on!")}</h2>
      {done === "taken" && <p>{t("When you've finished, scan the sticker again and leave the book at any street bookcase.")}</p>}
      {isAuthenticated && done === "taken" && sticker.book && <AddToShelf book={sticker.book} />}
    </section>
  );
}

// Someone who picked up a book in the street has never heard of Shelf. Members have.
function AboutShelf({ sticker }) {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return null;
  return (
    <section className="space-y-5 border-t border-border pt-7">
      {!isAuthenticated && (
        <>
          <div className="space-y-1.5">
            <h2 className="text-xl font-medium">{t("What's Shelf?")}</h2>
            <p className="text-muted-foreground">{t("A free way to lend and borrow books with friends. You don't need it for this book.")}</p>
          </div>
          <div className="pb-5"><ShelfVideo /></div>
        </>
      )}
      <Button size="lg" variant={isAuthenticated ? "outline" : "default"} className="w-full h-12 gap-2 text-base" asChild>
        <a href={deweyStickerUrl(sticker.code, sticker.book?.title, lang)}><MessageCircle className="w-5 h-5" /> {t("Text Dewey on WhatsApp")}</a>
      </Button>
      {!isAuthenticated && <p className="text-sm text-muted-foreground text-center">{t("Dewey is our librarian. Tell him you took the book, or ask him for one you're looking for. No app and no password.")}</p>}
    </section>
  );
}

function AddToShelf({ book }) {
  const [state, setState] = useState(""); // busy, added, error
  const add = async () => {
    setState("busy");
    try {
      await api.functions.invoke("createBook", { bookData: { ...book, status: "available" } });
      setState("added");
    } catch (e) {
      setState(e?.status === 409 ? "added" : "error"); // already there
    }
  };
  if (state === "added") return <p className="flex items-center gap-2 font-medium"><Check className="w-4 h-4" /> {t("It's on your shelf.")}</p>;
  return (
    <>
      <p>{t("Want friends to borrow it from you? Put it on your shelf.")}</p>
      <Button className="w-full h-11 gap-2" disabled={state === "busy"} onClick={add}>
        {state === "busy" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {t("Add to my shelf")}
      </Button>
      {state === "error" && <p role="alert" className="text-sm text-destructive">{t("Something went wrong. Please try again.")}</p>}
    </>
  );
}

function Journey({ sticker: { journey } }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-medium">{t("Its journey")}</h2>
      {journey.length === 0 ? <p className="text-muted-foreground">{t("Its journey starts with you.")}</p> : (
        <ol className="border-s-2 border-dotted border-marigold ms-1.5 space-y-5">
          {journey.map((e, i) => (
            <li key={i} className="relative ps-5">
              <span className={`absolute -start-[7px] top-1.5 w-3 h-3 rounded-full border-2 border-background ${e.kind === "left" ? "bg-primary" : "bg-marigold"}`} />
              <p className="font-medium leading-snug">
                {e.kind === "taken" ? t("Taken home by a reader")
                  : e.place ? <Link to={`/bookcases/${e.place.id}`} className="hover:underline"><bdi>{bookcaseName(e.place, lang) || t("Street bookcase")}</bdi></Link>
                    : t("Left at a street bookcase")}
              </p>
              <p className="text-sm text-muted-foreground">{dateOf(e.day)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
