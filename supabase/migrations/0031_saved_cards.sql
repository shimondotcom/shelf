-- The card someone saved for deposits (functions/shared/savedCards.ts). Stripe holds the card itself:
-- we keep only Stripe's ids and what a person needs to recognise it. Only the server reads or writes this.
--   auto           saved on the Profile page, where they agreed to its use for the usual deposit;
--                  false for one saved for a single deposit
--   covers_damage  the page where they saved it said that a lender can ask about damage
create table public.saved_cards (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  stripe_customer_id text not null,
  stripe_payment_method_id text not null,
  card_brand text,
  card_last4 text,
  exp_month integer,
  exp_year integer,
  auto boolean not null default false,
  covers_damage boolean not null default false,
  extra jsonb not null default '{}'::jsonb
);
create index saved_cards_user_idx on public.saved_cards (user_email);
create trigger saved_cards_updated before update on public.saved_cards for each row execute function public.set_updated_date();
alter table public.saved_cards enable row level security;
revoke all on public.saved_cards from anon, authenticated;
