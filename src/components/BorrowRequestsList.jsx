import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Inbox, Loader2, Check, X, Mail, Phone, MessageCircle, BookCheck, ChevronDown, ShieldCheck } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import EmptyNote from "@/components/EmptyNote";
import { Input } from "@/components/ui/input";
import DeclineRequestDialog from "@/components/DeclineRequestDialog";
import HandoverPlan from "@/components/HandoverPlan";
import { locale, rich, t } from "@/i18n";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { personName, shownEmail } from "@/lib/personName";

// Owner view of pending borrow requests — approve (checks the book out) or decline.
// With `title` it brings its own heading, and shows nothing at all when no one is waiting.
// On phones each request is one row that opens when tapped; on the Lending page, the ones
// waiting for an answer start open.
export default function BorrowRequestsList({ ownerEmail, onChange, pendingCount = 0, title }) {
  const [requests, setRequests] = useRemembered("borrow-requests", []);
  // Only show the spinner when the dashboard already knows there are pending
  // requests to fetch. If the count is 0, render the empty state immediately.
  const [loading, setLoading] = useState(pendingCount > 0 && !isRemembered("borrow-requests"));
  const [actingId, setActingId] = useState(null);
  const [decliningRequest, setDecliningRequest] = useState(null);
  // Deposits, for requests from people the owner may not know. null while loading or when off.
  // `known` says by request how well they know who is asking (howKnown in functions/shared/deposits.ts).
  const [deposits, setDeposits] = useState(null);
  // Everyone they're friends with, null while loading.
  const [friends, setFriends] = useState(null);
  // Requests where they just said whether they know the person, so they can change it.
  const [answered, setAnswered] = useState({});
  const [askingId, setAskingId] = useState(null);
  const [amount, setAmount] = useState("");
  // Rows opened or closed by hand on a phone, by request id.
  const [toggled, setToggled] = useState({});

  useEffect(() => {
    if (ownerEmail) {
      load();
    } else {
      setLoading(false);
    }
  }, [ownerEmail]);

  const loadDeposits = async () => {
    try {
      const [res, connections] = await Promise.all([
        api.functions.invoke("getMyDeposits", {}),
        api.entities.Connection.filter({ status: "accepted" }),
      ]);
      const known = new Set(connections.flatMap((c) => [c.requester_email, c.recipient_email]).map((e) => (e || "").toLowerCase()));
      setFriends(known);
      if (!res.data.enabled) return;
      setDeposits({
        terms: res.data.terms,
        known: res.data.known,
        byRequest: Object.fromEntries(res.data.deposits.filter((d) => d.role === "lender").map((d) => [d.lending_request_id, d])),
      });
    } catch (e) {
      console.error("Failed to load deposits", e);
    }
  };

  const load = async () => {
    try {
      const items = await api.entities.LendingRequest.filter(
        { owner_email: ownerEmail, status: { $in: ["pending", "approved"] } },
        "-created_date",
        100
      );
      setRequests(items);
      if (items.length) loadDeposits();
      onChange?.(items.length);
    } catch (e) {
      console.error("Failed to load borrow requests", e);
    } finally {
      setLoading(false);
    }
  };

  // "Do you know them?", about someone who came through the owner's invite link.
  const setKnown = (request, known) => setDeposits((d) => ({
    ...d,
    known: { ...d.known, ...Object.fromEntries(requests.filter((r) => (r.requester_email || "").toLowerCase() === (request.requester_email || "").toLowerCase()).map((r) => [r.id, known])) },
  }));
  const answerKnow = async (request, knows) => {
    setActingId(request.id);
    try {
      const { data } = await api.functions.invoke("respondLendingRequest", { request_id: request.id, action: "know", knows });
      setKnown(request, data.known);
      setAnswered((all) => ({ ...all, [request.id]: true }));
    } catch (e) {
      alert(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setActingId(null);
    }
  };

  const respond = async (request, action, { note, deposit } = {}) => {
    setActingId(request.id);
    try {
      const res = await api.functions.invoke("respondLendingRequest", {
        request_id: request.id,
        action,
        note: note || undefined,
        deposit_amount: deposit || undefined,
      });
      if (res?.data?.error) throw new Error(res.data.error);
      if (action === "approve") {
        if (deposit) await loadDeposits();
        setAskingId(null);
        // Arranging the handover comes next, so the row stays open.
        setToggled((all) => ({ ...all, [request.id]: true }));
        // Approved requests stay in the list, awaiting handover.
        setRequests(requests.map((r) => (r.id === request.id ? { ...r, status: "approved" } : r)));
      } else {
        const remaining = requests.filter((r) => r.id !== request.id);
        setRequests(remaining);
        onChange?.(remaining.length);
      }
    } catch (e) {
      alert(e?.response?.data?.error || e?.message || t("Something went wrong. Please try again."));
    } finally {
      setActingId(null);
      setDecliningRequest(null);
    }
  };

  if (title && requests.length === 0) return null;

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <EmptyNote icon={Inbox} title={t("No pending requests")}>
        {t("When a friend requests to borrow a book, it'll appear here for you to approve.")}
      </EmptyNote>
    );
  }

  const list = (
    <div className="grid gap-3 xl:grid-cols-2">
      {requests.map((r) => {
        const found = deposits?.byRequest[r.id];
        const deposit = found?.status === "cancelled" ? null : found;
        const waitingForCard = deposit?.status === "requested";
        const known = deposits?.known[r.id];
        const pending = r.status === "pending";
        const askKnow = pending && known === "unsure";
        const canAsk = pending && ["stranger", "unknown"].includes(known);
        const open = toggled[r.id] ?? (!title && r.status === "pending");
        const name = personName(r.requester_name, r.requester_email);
        return (
        <div key={r.id} className="min-w-0 border border-border rounded-xl bg-card md:flex md:items-start md:gap-3 md:p-4">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`request-${r.id}`}
            onClick={() => setToggled((all) => ({ ...all, [r.id]: !open }))}
            className="md:hidden flex w-full items-center gap-3 rounded-xl px-4 py-3 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Inbox className="w-5 h-5 shrink-0 text-primary" />
            <span className="flex-1 min-w-0">
              <span className="flex text-sm font-medium leading-snug"><bdi className={open ? "" : "truncate"}>{r.book_title}</bdi></span>
              <span className="block mt-0.5 text-xs text-muted-foreground">
                <bdi>{name}</bdi> · {r.status === "pending"
                  ? <span className="font-medium text-clay">{t("Waiting for your answer")}</span>
                  : t("Approved, not lent yet")}
              </span>
            </span>
            <ChevronDown className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          <div className="hidden md:flex w-9 h-9 rounded-full bg-purple-100 items-center justify-center shrink-0">
            <Inbox className="w-4 h-4 text-purple-600" />
          </div>
          <div id={`request-${r.id}`} className={`${open ? "px-4 pb-4" : "hidden"} md:block md:p-0 md:flex-1 min-w-0`}>
            {/* On phones the row above already says who and what, and the buttons below reach them. */}
            <div className="hidden md:block">
              <p className="text-sm font-medium leading-snug">{name}</p>
              {shownEmail(r.requester_email) && (
                <p className="text-xs text-muted-foreground truncate">{r.requester_email}</p>
              )}
              {r.requester_phone && (
                <p className="text-xs text-muted-foreground truncate">
                  {r.requester_phone_type === "whatsapp" ? "💬 " : "📞 "}{r.requester_phone}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                {rich("wants to borrow <0>\"{bookTitle}\"</0>", { bookTitle: r.book_title }, [<span className="font-medium text-foreground" />])}
              </p>
            </div>
            {r.status === "approved" && deposit && (
              <Link to={`/deposit/${deposit.id}`} className="inline-flex items-center gap-1 mt-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                <ShieldCheck className="w-3 h-3" />
                {waitingForCard
                  ? t("{amount} deposit: waiting for a card", { amount: deposit.amount_text })
                  : t("{amount} deposit ready: you can hand it over", { amount: deposit.amount_text })}
              </Link>
            )}
            {r.status === "approved" && !deposit && (
              <span className="hidden md:inline-block mt-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">
                {t("✓ Approved — mark as lent when you hand it over")}
              </span>
            )}
            {r.status === "approved" && !waitingForCard && (
              <HandoverPlan
                request={r}
                role="lender"
                name={name}
                friend={known === "friend"}
                unknown={known === "unknown"}
                stranger={!!friends && !friends.has((r.requester_email || "").toLowerCase())}
                onChange={(handover) => setRequests((all) => all.map((x) => (x.id === r.id ? { ...x, handover } : x)))}
              />
            )}
            {r.due_date && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("Requested until {dueDate}", { dueDate: new Date(r.due_date).toLocaleDateString(locale) })}
              </p>
            )}
            {r.notes && <p className="text-xs text-muted-foreground mt-1 italic">"{r.notes}"</p>}
            {askKnow && (
              <div className="mt-3 rounded-xl bg-muted/50 p-3 space-y-2">
                <p className="text-sm">{t("Do you know {name}? They joined Shelf with your invite link. If not, you can ask for a deposit. Only you see your answer.", { name })}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => answerKnow(r, true)} disabled={actingId === r.id}>{t("Yes, I know them")}</Button>
                  <Button size="sm" variant="outline" onClick={() => answerKnow(r, false)} disabled={actingId === r.id}>{t("No, I don't")}</Button>
                </div>
              </div>
            )}
            {pending && (known === "unknown" || (known === "friend" && answered[r.id])) && (
              <p className="mt-2 text-xs text-muted-foreground">
                {known === "unknown" ? t("You said you don't know {name}. Only you see this.", { name }) : t("You said you know {name}.", { name })}{" "}
                <button type="button" className="underline" onClick={() => setKnown(r, "unsure")}>{t("Change answer")}</button>
              </p>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              {askKnow ? null : pending ? (
                <Button
                  size="sm"
                  onClick={() => respond(r, "approve")}
                  disabled={actingId === r.id}
                  className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90 flex-1 sm:flex-none min-w-[130px]"
                >
                  {actingId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {t("Approve Request")}
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => respond(r, "handover")}
                  disabled={actingId === r.id || waitingForCard}
                  className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90 flex-1 sm:flex-none min-w-[130px]"
                >
                  {actingId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookCheck className="w-3.5 h-3.5" />}
                  {t("Mark as Lent")}
                </Button>
              )}
              {canAsk && askingId !== r.id && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => { setAskingId(r.id); setAmount(String(deposits.terms.suggested)); }}
                  disabled={actingId === r.id}
                  className="gap-1 flex-1 sm:flex-none"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> {t("Ask for a deposit")}
                </Button>
              )}
              {shownEmail(r.requester_email) && (
                <Button size="sm" variant="outline" className="gap-1 flex-1 sm:flex-none" asChild>
                  <a href={`mailto:${r.requester_email}?subject=${encodeURIComponent(t("Regarding your request for \"{bookTitle}\"", { bookTitle: r.book_title }))}`}>
                    <Mail className="w-3.5 h-3.5" /> {t("Message")}
                  </a>
                </Button>
              )}
              {r.requester_phone && (
                <Button size="sm" variant="outline" className="gap-1 flex-1 sm:flex-none" asChild>
                  {r.requester_phone_type === "whatsapp" ? (
                    <a href={`https://wa.me/${r.requester_phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                  ) : (
                    <a href={`tel:${r.requester_phone}`}>
                      <Phone className="w-3.5 h-3.5" /> {t("Call")}
                    </a>
                  )}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDecliningRequest(r)}
                disabled={actingId === r.id}
                className="gap-1 flex-1 sm:flex-none max-md:border-transparent max-md:bg-transparent max-md:text-muted-foreground"
              >
                <X className="w-3.5 h-3.5" /> {r.status === "approved" ? t("Cancel") : t("Decline")}
              </Button>
            </div>
            {canAsk && askingId === r.id && (
              <form
                className="mt-3 rounded-xl border border-border p-3 space-y-2"
                onSubmit={(e) => { e.preventDefault(); respond(r, "approve", { deposit: Number(amount) }); }}
              >
                <p className="text-xs text-muted-foreground">
                  {t("{name} saves a card before you hand the book over, and it's charged only if the book never comes back.", { name })}
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-sm">{deposits.terms.symbol}</span>
                  <Input
                    type="number" required min={deposits.terms.min} max={deposits.terms.max} step="1"
                    value={amount} onChange={(e) => setAmount(e.target.value)}
                    aria-label={t("Deposit amount")} className="h-9 w-24"
                  />
                  <Button size="sm" type="submit" disabled={actingId === r.id}>
                    {actingId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t("Approve with a deposit")}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
        );
      })}
      <DeclineRequestDialog
        request={decliningRequest}
        busy={!!decliningRequest && actingId === decliningRequest.id}
        onCancel={() => setDecliningRequest(null)}
        onConfirm={(note) => respond(decliningRequest, "reject", { note })}
      />
    </div>
  );

  if (!title) return list;
  return (
    <section className="mb-6 md:mb-10 md:space-y-3">
      <h2 className="sr-only md:not-sr-only font-fraunces md:text-2xl md:font-medium">{title}</h2>
      {list}
    </section>
  );
}
