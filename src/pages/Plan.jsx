import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Loader2, Sparkles } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import GroupShell from "@/components/groups/GroupShell";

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
        setError(errorText(e, "Could not load your plan."));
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
      setError(errorText(e, "Something went wrong. Try again."));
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
        <h1 className="font-fraunces text-2xl sm:text-3xl font-medium mb-2">Your plan</h1>
        <p className="text-muted-foreground">Everything is unlimited on this Shelf server.</p>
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
          Shelf Plus is the paid plan for Shelf hosted at shelf.is. Lending and borrowing are free; Dewey reading your
          photos costs real money per photo, so heavy use and running several groups is part of Plus, which pays for
          hosting. Shelf is{" "}
          <a className="underline" href="https://github.com/shimondotcom/shelf" target="_blank" rel="noopener noreferrer">
            open source
          </a>
          , so if you run your own copy it's free and unlimited.
        </p>
      </div>

      {justPaid && !isPlus && (
        <p className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">Thanks! Finishing your upgrade…</p>
      )}

      {isPlus && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm">
            <p className="font-medium inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-primary" /> You have Shelf Plus{justPaid ? ". Thank you!" : ""}
            </p>
            {sub?.current_period_end && (
              <p className="text-muted-foreground">
                {sub.cancel_at_period_end ? "Ends" : "Renews"} {new Date(sub.current_period_end).toLocaleDateString()}
                {sub.status === "past_due" ? ". Your last payment failed, so please update your card." : ""}
              </p>
            )}
          </div>
          {sub?.has_customer && (
            <Button variant="outline" disabled={busy} onClick={() => go("createBillingPortal", {})}>
              Manage billing
            </Button>
          )}
        </div>
      )}

      {error && <p className="mb-6 text-sm text-destructive">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <div>
            <h2 className="font-fraunces text-xl">Free</h2>
            <p className="text-2xl font-semibold">$0</p>
          </div>
          <ul className="space-y-2">
            <Feature>Your shelf, friends, lending, borrowing and waitlists</Feature>
            <Feature>Join as many lending groups as you like</Feature>
            <Feature>{limits.photo_scans} photo scans a month, with Dewey on WhatsApp or the shelf scan here</Feature>
            <Feature>Start {limits.groups} lending group of your own</Feature>
          </ul>
          {info?.signed_in && !isPlus && info.usage && (
            <p className="text-xs text-muted-foreground">
              This month: {info.usage.photo_scans} of {limits.photo_scans} photo scans. Groups you run:{" "}
              {info.usage.groups} of {limits.groups}.
            </p>
          )}
        </section>

        <section className="rounded-2xl border-2 border-primary bg-card p-6 space-y-4">
          <div>
            <h2 className="font-fraunces text-xl inline-flex items-center gap-1.5">
              Plus <Sparkles className="w-4 h-4 text-primary" />
            </h2>
            <p className="text-2xl font-semibold">
              {period === "year" ? `${dollars(prices.year)} a year` : `${dollars(prices.month)} a month`}
            </p>
            <div className="mt-2 inline-flex rounded-full border border-border p-0.5 text-xs">
              {["month", "year"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1 rounded-full ${period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  {p === "month" ? "Monthly" : `Yearly (save ${dollars(prices.month * 12 - prices.year)})`}
                </button>
              ))}
            </div>
          </div>
          <ul className="space-y-2">
            <Feature>Everything in Free</Feature>
            <Feature>Unlimited photo scans with Dewey</Feature>
            <Feature>Start as many lending groups as you like</Feature>
            <Feature>Keeps Shelf running for everyone</Feature>
          </ul>
          {!isPlus &&
            (info?.signed_in ? (
              <Button className="w-full" disabled={busy} onClick={() => go("createCheckout", { interval: period })}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Upgrade to Plus"}
              </Button>
            ) : (
              <Button asChild className="w-full">
                <Link to={LOGIN}>Sign in to upgrade</Link>
              </Button>
            ))}
          <p className="text-xs text-muted-foreground">Cancel any time. Billed by Ageless Industries, LLC through Stripe. See the <a className="underline" href="/terms">terms</a>.</p>
        </section>
      </div>
    </GroupShell>
  );
}
