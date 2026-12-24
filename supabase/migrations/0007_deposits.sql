-- Deposits for lending to people you aren't friends with (see functions/shared/deposits.ts).
-- One row per deposit a lender asked for. The card itself is held by Stripe; we keep only
-- its Stripe ids, brand and last four digits.
--
-- Only the server reads or writes this table: people see their own deposits through the
-- getMyDeposits function. There are deliberately no policies.

create table public.deposits (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  lending_request_id text not null,
  book_id text not null,
  book_title text,
  lender_email text not null,
  lender_name text,
  borrower_email text not null,
  borrower_name text,
  amount integer not null check (amount > 0),
  currency text not null,
  status text not null default 'requested' check (status in
    ('requested', 'saved', 'active', 'claimed', 'disputed', 'charging', 'charged', 'charge_failed', 'released', 'cancelled')),
  due_date date,
  stripe_customer_id text,
  stripe_payment_method_id text,
  card_brand text,
  card_last4 text,
  borrower_returned_at timestamptz,
  claimed_at timestamptz,
  charged_at timestamptz,
  stripe_payment_intent_id text,
  extra jsonb not null default '{}'::jsonb
);
create unique index deposits_request_key on public.deposits (lending_request_id);
create index deposits_book_idx on public.deposits (book_id);
create index deposits_lender_idx on public.deposits (lower(lender_email));
create index deposits_borrower_idx on public.deposits (lower(borrower_email));
create index deposits_status_idx on public.deposits (status);
create trigger deposits_updated before update on public.deposits for each row execute function public.set_updated_date();
alter table public.deposits enable row level security;
