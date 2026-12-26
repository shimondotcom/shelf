-- What a lender answered to "Do you know Dana?", about someone who became their friend only by
-- using their invite link (howKnown in functions/shared/deposits.ts). It's private to the lender:
-- the connections row can be read by both friends, so the answer isn't kept there. Only the server
-- reads or writes this table.
create table public.known_people (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  lender_email text not null,
  borrower_email text not null,
  knows boolean not null,
  extra jsonb not null default '{}'::jsonb
);
create index known_people_lender_idx on public.known_people (lender_email);
create trigger known_people_updated before update on public.known_people for each row execute function public.set_updated_date();
alter table public.known_people enable row level security;
revoke all on public.known_people from anon, authenticated;
