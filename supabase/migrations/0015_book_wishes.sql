-- Books people asked Dewey to look out for (server/agent/wishes.js). found_at is set once
-- they've been told. Only the server reads or writes this table.
create table public.book_wishes (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  title text not null,
  author text,
  book_id text,
  found_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index book_wishes_email_idx on public.book_wishes (user_email);
create trigger book_wishes_updated before update on public.book_wishes for each row execute function public.set_updated_date();
alter table public.book_wishes enable row level security;
revoke all on public.book_wishes from anon, authenticated;
