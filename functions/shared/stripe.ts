// Minimal Stripe REST client (fetch + form encoding), so no SDK is needed on either
// runtime. Uses STRIPE_SECRET_KEY: an sk_test_ key while testing, sk_live_ to charge.
import { PRICES } from './plans.ts';

// Pinned, so a change of the Stripe account's default version can't break payments.
const API_VERSION = '2026-09-30.endive';

function encode(obj: any, prefix = '', out: string[] = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') encode(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

export async function stripe(method: string, path: string, params?: any, opts: { idempotencyKey?: string } = {}) {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('Billing is not set up on this server.');
  const body = params ? encode(params).join('&') : '';
  const url = `https://api.stripe.com/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': API_VERSION,
      ...(opts.idempotencyKey ? { 'Idempotency-Key': opts.idempotencyKey } : {}) },
    body: method === 'GET' ? undefined : body,
  });
  const data = await res.json();
  // `stripe` marks an answer from Stripe, as opposed to a request that never got one.
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `Stripe error ${res.status}`), { stripe: data?.error || {}, status: res.status });
  return data;
}

const PRODUCT_ID = 'shelf_plus';

// The Plus price for 'month' or 'year', created in Stripe on first use, so a new
// Stripe account (test or live) needs no setup beyond the keys.
export async function plusPriceId(interval: 'month' | 'year') {
  const p = PRICES[interval];
  const found = await stripe('GET', 'prices', { 'lookup_keys[]': p.lookup_key, active: 'true', limit: 1 });
  if (found.data?.[0]) return found.data[0].id;
  try {
    await stripe('GET', `products/${PRODUCT_ID}`);
  } catch {
    await stripe('POST', 'products', { id: PRODUCT_ID, name: 'Shelf Plus', description: 'Start as many lending groups as you like on shelf.is.' });
  }
  const price = await stripe('POST', 'prices', {
    product: PRODUCT_ID, currency: 'usd', unit_amount: p.amount,
    recurring: { interval }, lookup_key: p.lookup_key, nickname: `Shelf Plus (${p.label})`,
  });
  return price.id;
}
