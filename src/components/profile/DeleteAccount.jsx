import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/api/client";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import { rich, t } from "@/i18n";

const clean = (s) => s.normalize("NFC").trim().toLowerCase();
const titles = (books) =>
  books.slice(0, 3).map((b) => b.title).join(", ") + (books.length > 3 ? ` +${books.length - 3}` : "");

// A quiet link at the bottom of the profile. Deleting takes typing the word on the screen.
export default function DeleteAccount() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  // Loans and a paid plan, to mention before it's too late. Null until they're known.
  const [found, setFound] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const word = t("delete");
  // The English word works everywhere, for people without that language's keyboard.
  const confirmed = [word, "delete"].map(clean).includes(clean(typed));

  const openDialog = async () => {
    setTyped("");
    setError("");
    setFound(null);
    setOpen(true);
    const [lent, borrowed, plan] = await Promise.allSettled([
      api.entities.Book.filter({ owner_email: user.email, status: "checked_out" }),
      api.functions.invoke("getBorrowedBooks", {}).then((r) => r.data.books),
      api.functions.invoke("getMyPlan", {}).then((r) => r.data),
    ]);
    setFound({
      lent: lent.value || [],
      borrowed: (borrowed.value || []).filter((b) => b.owner_email !== user.email),
      paid: plan.value?.plan === "plus" && !!plan.value.subscription?.has_customer,
    });
  };

  const handleDelete = async (e) => {
    e.preventDefault();
    if (!confirmed || !found || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await api.auth.deleteMe();
      logout(true);
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  };

  return (
    <div className="mt-4 px-5">
      <button
        type="button"
        onClick={openDialog}
        className="py-2 text-xs text-muted-foreground hover:text-destructive hover:underline underline-offset-4"
      >
        {t("Delete Account")}
      </button>
      <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
        <AlertDialogContent className="max-h-[100dvh] overflow-y-auto">
          <form onSubmit={handleDelete} className="grid gap-4">
            <AlertDialogHeader>
              <AlertDialogTitle>{t("Delete your account?")}</AlertDialogTitle>
              <AlertDialogDescription>{t("This deletes for good, and cannot be undone:")}</AlertDialogDescription>
            </AlertDialogHeader>
            <ul className="list-disc ps-5 space-y-1 text-sm text-muted-foreground">
              <li>{t("Your profile, your shelves and every book on them")}</li>
              <li>{t("Your friends, group memberships and borrow requests")}</li>
              <li>{t("What you're reading and your conversations with Dewey")}</li>
            </ul>
            {found && (found.lent.length > 0 || found.borrowed.length > 0 || found.paid) && (
              <div className="rounded-md bg-destructive/10 p-3 space-y-2 text-sm text-foreground">
                {found.lent.length > 0 && (
                  <p>{t("Still lent out: {titles}. Shelf won't remember who has them.", { titles: titles(found.lent) })}</p>
                )}
                {found.borrowed.length > 0 && (
                  <p>{t("Still borrowed: {titles}. Please give them back.", { titles: titles(found.borrowed) })}</p>
                )}
                {found.paid && <p>{t("Your Shelf Plus plan ends right away, with no refund for the time left.")}</p>}
              </div>
            )}
            <div className="space-y-2">
              <label htmlFor="delete-word" className="block text-sm text-foreground">
                {rich("Type <0>{word}</0> to confirm", { word }, [<strong />])}
              </label>
              <Input
                id="delete-word"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={deleting}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel type="button" disabled={deleting}>{t("Cancel")}</AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={!confirmed || !found || deleting}>
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("Delete Account")}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
