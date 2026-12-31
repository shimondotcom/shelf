import { useEffect, useRef, useState } from "react";
import { api } from "@/api/client";
import { SettingRow } from "@/components/profile/SettingRow";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const invoke = (body) => api.functions.invoke("savedCard", body).then((r) => r.data);
const cardName = (c) => `${c.brand ? c.brand[0].toUpperCase() + c.brand.slice(1) : ""} •••• ${c.last4}`.trim();

// The card used for deposits (functions/shared/savedCards.ts): save one ahead of time, change it or
// remove it. Stripe has the page where it's typed. Dewey links here (/profile#card).
export default function DepositCardRow() {
  const confirm = useConfirm();
  const [data, setData] = useState(null); // { enabled, card, usual }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef(null);
  const shown = !!data?.enabled;

  useEffect(() => {
    const url = new URL(window.location.href);
    const session = url.searchParams.get("card_session"); // back from Stripe
    invoke(session ? { action: "finish", session_id: session } : { action: "get" })
      .then((next) => {
        setData(next);
        if (!session) return;
        if (!next.card) setError(t("Something went wrong. Please try again."));
        url.searchParams.delete("card_session");
        window.history.replaceState(window.history.state, "", url);
      })
      .catch((e) => {
        console.error("Could not load the saved card", e);
        // Still show the row to someone who has just saved a card.
        if (session) { setData({ enabled: true, card: null }); setError(t("Something went wrong. Please try again.")); }
      });
  }, []);

  useEffect(() => {
    if (shown && window.location.hash === "#card") box.current?.scrollIntoView({ block: "center" });
  }, [shown]);

  if (!shown) return null;
  const { card, usual } = data;

  const run = async (work) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      console.error("Saved card", e);
      const title = e.response?.data?.in_use ?? e.data?.in_use;
      setError(title ? t("The deposit for \"{title}\" still needs this card. You can remove it once that's settled.", { title }) : t("Something went wrong. Please try again."));
      setBusy(false);
    }
  };
  // Stays busy while the browser goes to Stripe.
  const save = () => run(async () => { window.location.href = (await invoke({ action: "start" })).url; });
  const remove = async () => {
    if (!(await confirm({ title: t("Remove your card?"), description: t("Next time a lender asks for a deposit, you'll have to save one again."), confirmText: t("Remove") }))) return;
    run(async () => { setData(await invoke({ action: "remove" })); setBusy(false); });
  };

  const expires = card?.exp_month ? `${String(card.exp_month).padStart(2, "0")}/${String(card.exp_year).slice(-2)}` : "";
  return (
    <div ref={box} id="card">
      <SettingRow
        wide={!!card}
        title={t("Card for deposits")}
        note={card ? (
          <>
            <span className="block text-foreground"><bdi dir="ltr">{cardName(card)}</bdi>{expires && <> · {t("expires {date}", { date: expires })}</>}</span>
            {card.auto && usual
              ? t("Used when a lender asks for a deposit of up to {dollars} or {shekels}. It's charged only if the book never comes back. For more than that, we ask you first.", { dollars: usual.usd, shekels: usual.ils })
              : t("We offer it when a lender asks for a deposit, and use it only when you say so.")}
          </>
        ) : t("Optional. Save one now, and you won't have to stop for it when you borrow from someone you don't know. Nothing is charged unless a book never comes back.")}
        error={error}
      >
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={save} disabled={busy}>{card ? t("Change") : t("Save a card")}</Button>
          {card && <Button variant="ghost" size="sm" onClick={remove} disabled={busy}>{t("Remove")}</Button>}
        </div>
      </SettingRow>
    </div>
  );
}
