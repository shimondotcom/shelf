import { PRICES } from "./plans.js";
const API_VERSION = "2026-09-30.endive";
function encode(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === void 0 || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") encode(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}
async function stripe(method, path, params, opts = {}) {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("Billing is not set up on this server.");
  const body = params ? encode(params).join("&") : "";
  const url = `https://api.stripe.com/v1/${path}${method === "GET" && body ? `?${body}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": API_VERSION,
      ...opts.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : {}
    },
    body: method === "GET" ? void 0 : body
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `Stripe error ${res.status}`), { stripe: data?.error || {}, status: res.status });
  return data;
}
const PRODUCT_ID = "shelf_plus";
async function plusPriceId(interval) {
  const p = PRICES[interval];
  const found = await stripe("GET", "prices", { "lookup_keys[]": p.lookup_key, active: "true", limit: 1 });
  if (found.data?.[0]) return found.data[0].id;
  try {
    await stripe("GET", `products/${PRODUCT_ID}`);
  } catch {
    await stripe("POST", "products", { id: PRODUCT_ID, name: "Shelf Plus", description: "Start as many lending groups as you like on shelf.is." });
  }
  const price = await stripe("POST", "prices", {
    product: PRODUCT_ID,
    currency: "usd",
    unit_amount: p.amount,
    recurring: { interval },
    lookup_key: p.lookup_key,
    nickname: `Shelf Plus (${p.label})`
  });
  return price.id;
}
export {
  plusPriceId,
  stripe
};
