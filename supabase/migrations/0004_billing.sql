-- Shelf Plus (paid hosted plan on shelf.is). Billing is off on servers without
-- STRIPE_SECRET_KEY, so self-hosted copies never read these tables.
--
-- subscriptions: one row per person, written only by the Stripe webhook (service role).
-- usage_events:  one row per AI photo scan (Dewey or the web shelf scan), for the free limit.
-- People can read their own rows; nobody but the server can write them.

create table public.subscriptions (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  plan text not null default 'plus',
  status text,
  stripe_customer_id text,
  stripe_subscription_id text,
  price_interval text,
  current_period_end timestamptz,
  cancel_at_period_end boolean default false,
  extra jsonb not null default '{}'::jsonb
);
create unique index subscriptions_user_email_key on public.subscriptions (lower(user_email));
create index subscriptions_customer_idx on public.subscriptions (stripe_customer_id);
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_date();
alter table public.subscriptions enable row level security;
create policy "subscriptions_select" on public.subscriptions for select to authenticated
  using ((lower(user_email) = public.auth_email() or public.is_admin()));

create table public.usage_events (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  kind text not null,
  extra jsonb not null default '{}'::jsonb
);
create index usage_events_user_kind_idx on public.usage_events (lower(user_email), kind, created_date);
alter table public.usage_events enable row level security;
create policy "usage_events_select" on public.usage_events for select to authenticated
  using ((lower(user_email) = public.auth_email() or public.is_admin()));
