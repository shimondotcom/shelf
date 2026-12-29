// The page behind a "This book belongs to:" sticker, inside a book somebody owns. What it shows
// depends on who scans it: the owner, whoever has it on loan, or anyone else. Finding a book needs
// no account. The rules are in functions/shared/homeStickers.ts.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { addMonths } from "date-fns";
import { BookOpen, Gift, HandHeart, Loader2, MapPin, MessageCircle, Undo2 } from "lucide-react";
import { api } from "@/api/client";
import DateField from "@/components/DateField";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import AboutShelf from "@/components/stickers/AboutShelf";
import BookCover from "@/components/stickers/BookCover";
import NameBook from "@/components/stickers/NameBook";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/AuthContext";
import { deweyChatUrl } from "@/lib/dewey";
import { parseDueDate, toDateOnly } from "@/lib/loanDates";
import { lang, locale, t, tServer } from "@/i18n";

const dateOf = (day) => parseDueDate(day).toLocaleDateString(locale, { day: "numeric", month: "long" });

// onFree: the book was given away, so the sticker's page is the one for free books from now on.
export default function HomeSticker({ code, count, onFree }) {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [params] = useSearchParams();
  const [sticker, setSticker] = useState(null);
  const [step, setStep] = useState(""); // borrow, found, write, or what was just done: told, asked, sent, back, waiting
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = useConfirm();

  const send = async (action, rest = {}) => {
    const { data } = await api.functions.invoke("homeSticker", { code, action, ...rest });
    if (data.sticker?.home) setSticker(data.sticker);
    else onFree();
    return data;
  };
  // Shows what went wrong, and answers whether it worked.
  const run = async (work) => {
    setBusy(true);
    setError("");
    try {
      await work();
      return true;
    } catch (e) {
      setError(tServer(e?.message) || t("Something went wrong. Please try again."));
      return false;
    } finally { setBusy(false); }
  };
  useEffect(() => {
    if (isLoadingAuth) return;
    // Back from signing in, which they did to borrow it.
    run(() => send("open", { count })).then((ok) => { if (ok && isAuthenticated && params.get("do") === "borrow") setStep("borrow"); });
  }, [code, isLoadingAuth, isAuthenticated]);

  if (!sticker) return error ? <p role="alert" className="py-20 text-center text-muted-foreground">{error}</p>
    : <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 animate-spin text-muted-foreground" /></div>;

  const signIn = (then = "") => api.auth.redirectToLogin(`${window.location.origin}/b/${code}${then && `?do=${then}`}`);
  const act = (action, next = "") => async (rest) => { if (await run(() => send(action, rest))) setStep(next); };
  const giveBack = () => run(async () => {
    const { data } = await api.functions.invoke("returnBook", { book_id: sticker.book_id });
    await send("open");
    setStep(data.awaiting_owner ? "waiting" : "back");
  });
  const shared = { sticker, step, setStep, busy, act };

  return (
    <>
      {sticker.role === "new" ? (
        <Unclaimed signedIn={isAuthenticated} signIn={() => signIn()} code={code} onName={(book) => send("claim", book)} />
      ) : (
        <>
          <Book sticker={sticker} />
          {sticker.role === "owner" ? <Owner {...shared} confirm={confirm} giveBack={giveBack} />
            : sticker.role === "borrower" ? <Borrower {...shared} giveBack={giveBack} />
            : <Visitor {...shared} onBorrow={() => (isAuthenticated ? setStep("borrow") : signIn("borrow"))} />}
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {sticker.role !== "owner" && (
        <AboutShelf
          intro={t("A free way to lend and borrow books with friends.")}
          dewey={deweyChatUrl(lang)}
          note={t("Dewey is our librarian. He helps you lend and borrow books in WhatsApp. No app and no password.")}
        />
      )}
    </>
  );
}

const nameOf = (sticker) => sticker.name || t("the owner");

function Book({ sticker: { book, name, role } }) {
  return (
    <header className="flex gap-4 items-center">
      <BookCover url={book?.cover_image} className="w-28 rounded-lg shadow-md" />
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-2xl font-medium leading-tight break-words">{book ? <bdi>{book.title}</bdi> : t("A book")}</h1>
        {book?.author && <p className="text-muted-foreground"><bdi>{book.author}</bdi></p>}
        <p className="font-medium text-primary">{role === "owner" ? t("Your book") : name ? t("{name}'s book", { name }) : t("Somebody's book")}</p>
      </div>
    </header>
  );
}

const Panel = ({ title, children }) => (
  <section className="rounded-2xl bg-accent text-accent-foreground p-5 space-y-2" role="status">
    <h2 className="text-xl font-medium">{title}</h2>
    {children && <p>{children}</p>}
  </section>
);

function Big({ icon: Icon, busy, children, ...props }) {
  return (
    <Button size="lg" className="w-full h-auto min-h-14 whitespace-normal gap-2 text-base" disabled={busy} {...props}>
      {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : Icon && <Icon className="w-5 h-5" />} {children}
    </Button>
  );
}
const Small = ({ children }) => <p className="text-sm text-muted-foreground text-center">{children}</p>;

function Unclaimed({ signedIn, signIn, code, onName }) {
  return (
    <>
      <header className="space-y-2">
        <h1 className="text-3xl font-medium leading-tight">{signedIn ? t("Which of your books is this?") : t("Is this your book?")}</h1>
        <p className="text-muted-foreground">
          {signedIn ? t("Tell us once. After that, whoever scans the sticker sees the title and your first name, never your phone number or email.")
            : t("Nobody has said yet whose book this is. If it's yours, sign in and tell us which one it is.")}
        </p>
      </header>
      {signedIn ? <NameBook code={code} onName={onName} /> : <Big icon={BookOpen} onClick={signIn}>{t("It's my book")}</Big>}
    </>
  );
}

function Visitor({ sticker, step, setStep, busy, act, onBorrow }) {
  const name = nameOf(sticker);
  const [due, setDue] = useState(() => toDateOnly(addMonths(new Date(), 1)));

  if (step === "asked" || (sticker.asked && !["found", "write", "told", "sent"].includes(step))) {
    return <Panel title={t("We asked {name}", { name })}>{t("Once {name} says yes, the book is marked as with you, and we'll remind you when it's due back.", { name })}</Panel>;
  }
  if (step === "told") return <Panel title={t("Thank you!")}>{t("We asked {name} if the book was given away. Scan the sticker again in a day or two to see the answer.", { name })}</Panel>;
  if (step === "sent") return <Panel title={t("Thank you!")}>{t("We sent your message to {name}.", { name })}</Panel>;
  if (step === "write") return <Write name={name} busy={busy} onSend={act("found", "sent")} onBack={() => setStep("")} />;
  if (step === "borrow") {
    return (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act("borrow", "asked")({ due_date: due }); }}>
        <label htmlFor="sticker-due" className="text-xl font-medium block">{t("When will you bring it back?")}</label>
        <DateField id="sticker-due" value={due} onChange={setDue} min={toDateOnly(new Date())} optional />
        <Big busy={busy} type="submit">{t("Ask {name}", { name })}</Big>
        <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={() => setStep("")}>{t("Cancel")}</Button>
      </form>
    );
  }
  if (step === "found") {
    return (
      <div className="space-y-2.5">
        <h2 className="text-xl font-medium pb-1">{t("Where did you find it?")}</h2>
        <Big icon={MapPin} busy={busy} onClick={() => act("found", "told")({ place: "shelf" })}>{t("On a public bookshelf")}</Big>
        <Big variant="outline" disabled={busy} onClick={() => setStep("write")}>{t("Somewhere else")}</Big>
        <Small>{t("If it was on a public bookshelf, we'll ask {name} if it was given away.", { name })}</Small>
      </div>
    );
  }
  if (sticker.wanted) {
    return (
      <div className="space-y-3">
        <Panel title={t("{name} wants it back", { name })}>{t("Please keep it safe, and write how {name} can get it from you.", { name })}</Panel>
        <Big icon={MessageCircle} onClick={() => setStep("write")}>{t("Write to {name}", { name })}</Big>
        {sticker.can_borrow && <Big variant="outline" onClick={onBorrow}>{t("I'm borrowing it")}</Big>}
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      {sticker.can_borrow && <Big icon={HandHeart} onClick={onBorrow}>{t("I'm borrowing it")}</Big>}
      <Big variant={sticker.can_borrow ? "outline" : "default"} onClick={() => setStep("found")}>{t("I found this book")}</Big>
      {sticker.can_borrow && <Small>{t("If you borrow it, we'll ask {name} to confirm.", { name })}</Small>}
    </div>
  );
}

function Write({ name, busy, onSend, onBack }) {
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSend({ place: "else", message, contact }); }}>
      <h2 className="text-xl font-medium">{t("Tell {name} you have it", { name })}</h2>
      <Textarea dir={message ? "auto" : undefined} className="min-h-28 text-base" maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)}
        placeholder={t("Where did you find it?")} aria-label={t("Your message")} />
      <Input dir={contact ? "auto" : undefined} className="h-11 text-base" maxLength={150} value={contact} onChange={(e) => setContact(e.target.value)}
        placeholder={t("Your phone number or email")} aria-label={t("Your phone number or email")} />
      <Big busy={busy} disabled={busy || (message.trim().length < 2 && contact.trim().length < 2)} type="submit">{t("Send")}</Big>
      <Small>{t("Only {name} sees this, and we delete it after 30 days. You won't see {name}'s phone number or email.", { name })}</Small>
      <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={onBack}>{t("Cancel")}</Button>
    </form>
  );
}

function Borrower({ sticker, step, busy, giveBack }) {
  const name = nameOf(sticker);
  if (step === "waiting") return <Panel title={t("Thank you!")}>{t("We told {name}. The loan ends once {name} confirms the book is back.", { name })}</Panel>;
  return (
    <div className="space-y-3">
      <Panel title={t("Enjoy the book!")}>
        {sticker.due_date ? t("It's due back on {date}, and we'll remind you.", { date: dateOf(sticker.due_date) }) : t("When you've finished, give it back and scan the sticker again.")}
      </Panel>
      <Big icon={Undo2} variant="outline" busy={busy} onClick={giveBack}>{t("I'm giving it back")}</Big>
    </div>
  );
}

function Owner({ sticker, step, busy, act, confirm, giveBack }) {
  const ask = async (options, work) => { if (await confirm(options)) work(); };
  const giveAway = () => ask({
    title: t("Give this book away?"),
    description: t("It leaves your shelf, and the sticker shows everyone that it's a free book. Whoever has it can keep it or pass it on."),
    confirmText: t("Give it away"),
  }, act("give_away"));
  const open = sticker.finds.find((f) => f.place === "shelf" && f.status === "open");
  const letters = sticker.finds.filter((f) => f.place === "else");
  return (
    <div className="space-y-5">
      {open && (
        <section className="rounded-2xl bg-accent text-accent-foreground p-5 space-y-3">
          <h2 className="text-xl font-medium">{t("Did you give it away?")}</h2>
          <p>{t("Someone says this book was on a public bookshelf.")}</p>
          {sticker.out ? <p className="font-medium">{t("It's marked as lent out, so it can't be given away until it's back.")}</p>
            : <Big busy={busy} onClick={() => act("answer")({ find_id: open.id, free: true })}>{t("Yes, it's free")}</Big>}
          <Big variant="outline" disabled={busy} onClick={() => act("answer")({ find_id: open.id, free: false })}>{t("No, I want it back")}</Big>
        </section>
      )}
      {letters.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-medium">{t("Someone found it")}</h2>
          {letters.map((f) => (
            <div key={f.id} className="rounded-2xl border border-border bg-card p-4 space-y-1.5">
              {f.message && <p className="break-words"><bdi>{f.message}</bdi></p>}
              {f.contact && <p className="font-medium break-words select-all"><bdi>{f.contact}</bdi></p>}
              <p className="text-sm text-muted-foreground">{dateOf(f.day)}</p>
            </div>
          ))}
          <p className="text-sm text-muted-foreground">{t("We don't know who wrote this, so meet somewhere public. Messages are deleted after 30 days.")}</p>
        </section>
      )}
      {step === "back" ? <Panel title={t("It's back on your shelf.")} /> : sticker.out ? (
        <div className="space-y-3">
          <p>{sticker.borrower ? t("{name} has it now.", { name: sticker.borrower }) : t("It's lent out now.")}</p>
          <Big icon={Undo2} busy={busy} onClick={giveBack}>{t("I have it back")}</Big>
        </div>
      ) : <p className="text-muted-foreground">{t("When someone borrows it, ask them to scan the sticker. You say yes, and Shelf remembers who has it.")}</p>}
      <div className="space-y-2.5">
        <Button variant="outline" className="w-full h-11" asChild><Link to="/dashboard">{t("My shelf")}</Link></Button>
        {!sticker.out && !open && <Button variant="outline" className="w-full h-11 gap-2" disabled={busy} onClick={giveAway}><Gift className="w-4 h-4" /> {t("I'm giving it away")}</Button>}
        <Button variant="ghost" className="w-full text-muted-foreground" disabled={busy} onClick={() => ask({
          title: t("Use this sticker for another book?"), description: t("The book stays on your shelf."), confirmText: t("Yes"),
        }, act("release"))}>{t("This sticker is in another book")}</Button>
      </div>
    </div>
  );
}
