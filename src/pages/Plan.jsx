import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Loader2, Sparkles } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import GroupShell from "@/components/groups/GroupShell";
import { locale, rich, t, tn } from "@/i18n";

const dollars = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const errorText = (e, fallback) => e?.response?.data?.error || e?.message || fallback;
const LOGIN = `/login?next=${encodeURIComponent("/plan")}`;

function Feature({ children }) {
  return (
    <li className="flex gap-2 text-sm">
      <Check className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
      <span>{children}</span>
    </li>
  );
}

// /plan (and /pricing): Free vs Shelf Plus, the person's usage this month,
// and the way into Stripe Checkout or the Stripe billing portal.
export default function Plan() {
  const [params] = useSearchParams();
  const justPaid = params.get("checkout") === "success";
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState("year");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let tries = 0;
    let timer;
    const load = async () => {
      try {
        const res = await api.functions.invoke("getMyPlan", {});
        setInfo(res.data);
        // Right after Checkout the webhook can be a few seconds behind.
        if (justPaid && res.data?.plan === "free" && tries++ < 6) timer = setTimeout(load, 2000);
      } catch (e) {
        setError(errorText(e, t("Could not load your plan.")));
      }
    };
    load();
    return () => clearTimeout(timer);
  }, [justPaid]);

  const go = async (fn, payload) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.functions.invoke(fn, payload);
      window.location.href = res.data.url;
    } catch (e) {
      if (e?.status === 401) {
        window.location.href = LOGIN;
        return;
      }
      setError(errorText(e, t("Something went wrong. Try again.")));
      setBusy(false);
    }
  };

  if (!info && !error) {
    return (
      <GroupShell>
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </GroupShell>
    );
  }

  if (info && !info.billing) {
    return (
      <GroupShell>
        <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-2">{t("Your plan")}</h1>
        <p className="text-muted-foreground">{t("Everything is unlimited on this Shelf server.")}</p>
      </GroupShell>
    );
  }

  const limits = info?.free_limits || { photo_scans: 30, groups: 1 };
  const prices = info?.prices || { month: 400, year: 3600 };
  const isPlus = info?.plan === "plus";
  const sub = info?.subscription;

  return (
    <GroupShell>
      <div className="mb-8 max-w-2xl">
        <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-1">Shelf Plus</h1>
        <p className="text-muted-foreground text-sm">
          {rich("Shelf Plus is the paid plan for Shelf hosted at shelf.is. Lending and borrowing are free; Dewey reading your photos costs real money per photo, so heavy use and running several groups is part of Plus, which pays for hosting. Shelf is <0>open source</0>, so if you run your own copy it's free and unlimited.", {}, [<a className="underline" href="https://github.com/shimondotcom/shelf" target="_blank" rel="noopener noreferrer" />])}
        </p>
      </div>

      {justPaid && !isPlus && (
        <p className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">{t("Thanks! Finishing your upgrade…")}</p>
      )}

      {isPlus && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm">
            <p className="font-medium inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-primary" /> {justPaid ? t("You have Shelf Plus. Thank you!") : t("You have Shelf Plus")}
            </p>
            {sub?.current_period_end && (
              <p className="text-muted-foreground">
                {sub.cancel_at_period_end ? t("Ends") : t("Renews")} {new Date(sub.current_period_end).toLocaleDateString(locale)}
                {sub.status === "past_due" ? t(". Your last payment failed, so please update your card.") : ""}
              </p>
            )}
          </div>
          {sub?.has_customer && (
            <Button variant="outline" disabled={busy} onClick={() => go("createBillingPortal", {})}>
              {t("Manage billing")}
            </Button>
          )}
        </div>
      )}

      {error && <p className="mb-6 text-sm text-destructive">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <div>
            <h2 className="font-fraunces text-xl">{t("Free")}</h2>
            <p className="text-2xl font-semibold">$0</p>
          </div>
          <ul className="space-y-2">
            <Feature>{t("Your shelf, friends, lending, borrowing and waitlists")}</Feature>
            <Feature>{t("Join as many lending groups as you like")}</Feature>
            <Feature>{t("{photoScans} photo scans a month, with Dewey on WhatsApp or the shelf scan here", { photoScans: limits.photo_scans })}</Feature>
            <Feature>{tn(limits.groups, "Start {count} lending group of your own", "Start {count} lending groups of your own")}</Feature>
          </ul>
          {info?.signed_in && !isPlus && info.usage && (
            <p className="text-xs text-muted-foreground">
              {t("This month: {photoScans} of {limit} photo scans. Groups you run: {groups} of {groupLimit}.", { photoScans: info.usage.photo_scans, limit: limits.photo_scans, groups: info.usage.groups, groupLimit: limits.groups })}
            </p>
          )}
        </section>

        <section className="rounded-2xl border-2 border-primary bg-card p-6 space-y-4">
          <div>
            <h2 className="font-fraunces text-xl inline-flex items-center gap-1.5">
              Plus <Sparkles className="w-4 h-4 text-primary" />
            </h2>
            <p className="text-2xl font-semibold">
              {period === "year" ? t("{year} a year", { year: dollars(prices.year) }) : t("{month} a month", { month: dollars(prices.month) })}
            </p>
            <div className="mt-2 inline-flex rounded-full border border-border p-0.5 text-xs">
              {["month", "year"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1 rounded-full ${period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  {p === "month" ? t("Monthly") : t("Yearly (save {month})", { month: dollars(prices.month * 12 - prices.year) })}
                </button>
              ))}
            </div>
          </div>
          <ul className="space-y-2">
            <Feature>{t("Everything in Free")}</Feature>
            <Feature>{t("Unlimited photo scans with Dewey")}</Feature>
            <Feature>{t("Start as many lending groups as you like")}</Feature>
            <Feature>{t("Keeps Shelf running for everyone")}</Feature>
          </ul>
          {!isPlus &&
            (info?.signed_in ? (
              <Button className="w-full" disabled={busy} onClick={() => go("createCheckout", { interval: period })}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t("Upgrade to Plus")}
              </Button>
            ) : (
              <Button asChild className="w-full">
                <Link to={LOGIN}>{t("Sign in to upgrade")}</Link>
              </Button>
            ))}
          <p className="text-xs text-muted-foreground">{rich("Cancel any time. Billed by Ageless Industries, LLC through Stripe. See the <0>terms</0>.", {}, [<a className="underline" href="/terms" />])}</p>
        </section>
      </div>
    </GroupShell>
  );
}
