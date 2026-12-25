-- Messages Dewey is answering right now, so that ones sent in a row are answered in order, and
-- together when they belong together (server/agent/turns.js). A row is deleted as soon as its
-- message is answered. Only the server reads or writes this table.
create table public.dewey_turns (
  id text primary key,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  text text
);
create index dewey_turns_email_idx on public.dewey_turns (user_email);
create trigger dewey_turns_updated before update on public.dewey_turns for each row execute function public.set_updated_date();
alter table public.dewey_turns enable row level security;
revoke all on public.dewey_turns from anon, authenticated;
