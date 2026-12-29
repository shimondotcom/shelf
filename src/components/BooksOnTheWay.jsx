import { useEffect, useState } from "react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import HandoverPlan from "@/components/HandoverPlan";
import { rich, t, tServer } from "@/i18n";
import { useRemembered } from "@/lib/remembered";
import { useOnReturn } from "@/hooks/useOnReturn";

// An old yes that led nowhere isn't worth showing.
const RECENT = 60 * 24 * 60 * 60 * 1000;

// Books they asked for and don't have yet: waiting for an answer, or approved, with where to pick
// each one up or when to meet. Any of them can be cancelled. Shows nothing when there are none.
export default function BooksOnTheWay({ email, onPickedUp }) {
  const [requests, setRequests] = useRemembered("books-on-the-way", []);
  const [cancelling, setCancelling] = useState(null);
  const confirm = useConfirm();

  const load = async () => {
    try {
      const { data } = await api.functions.invoke("getMyRequests", {});
      setRequests(data.requests.filter((r) => r.status === "pending" || r.handover || Date.now() - new Date(r.updated_date).getTime() < RECENT));
    } catch (e) {
      console.error("Failed to load books on the way", e);
    }
  };
  useEffect(() => { if (email) load(); }, [email]);
  useOnReturn(load);

  const cancel = async (r, name) => {
    const sure = await confirm({
      title: t("Cancel your request?"), description: t("{name} will hear that you no longer need \"{title}\".", { name, title: r.book_title }),
      confirmText: t("Cancel request"), cancelText: t("Keep Request"),
    });
    if (!sure) return;
    setCancelling(r.id);
    try {
      await api.functions.invoke("cancelBorrowRequest", { request_id: r.id });
      setRequests((all) => all.filter((x) => x.id !== r.id));
    } catch (e) {
      alert(tServer(e?.response?.data?.error) || t("Something went wrong. Please try again."));
      load(); // it may have been answered meanwhile
    } finally {
      setCancelling(null);
    }
  };

  if (!requests.length) return null;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {requests.map((r) => {
        const name = r.owner_name || t("A member");
        return (
          <div key={r.id} className="p-4 border border-border rounded-xl bg-card">
            <p className="text-sm text-muted-foreground">
              {rich("<0>{title}</0> from {name}", { title: r.book_title, name }, [<span className="font-medium text-foreground" />])}
            </p>
            {r.status === "pending" ? (
              <p className="mt-1 text-sm">{t("Waiting for {name} to answer", { name })}</p>
            ) : (
              <HandoverPlan
                request={r}
                role="borrower"
                name={name}
                onChange={(handover) => setRequests((all) => all.map((x) => (x.id === r.id ? { ...x, handover } : x)))}
                onPickedUp={() => { setRequests((all) => all.filter((x) => x.id !== r.id)); onPickedUp?.(); }}
              />
            )}
            <Button size="sm" variant="ghost" className="mt-2 -ms-3 text-muted-foreground" disabled={cancelling === r.id} onClick={() => cancel(r, name)}>
              {t("Cancel request")}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
