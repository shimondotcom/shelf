import { useEffect, useState } from "react";
import { api } from "@/api/client";
import { cn } from "@/lib/utils";
import { locale, t } from "@/i18n";

// "$12,000", for a whole number of dollars.
const dollars = (n) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(n);

// About what all the books on Shelf cost new (functions/shared/bookWorth.ts). It keeps its place
// until the number is there, so nothing on the page moves. `beyond`: for a page about one city.
export default function BookWorth({ beyond = false, className }) {
  const [worth, setWorth] = useState(null);
  useEffect(() => {
    api.functions.invoke("getPlatformStats").then((res) => setWorth(res.data?.worth || null)).catch(console.error);
  }, []);
  const amount = dollars(worth || 10000);
  return (
    <p className={cn(className, !worth && "invisible")} aria-hidden={!worth || undefined}>
      {beyond ? t("In Tel Aviv and beyond, Shelf already has books that cost about {amount} new.", { amount }) : t("On Shelf today: books that cost about {amount} new.", { amount })}
    </p>
  );
}
