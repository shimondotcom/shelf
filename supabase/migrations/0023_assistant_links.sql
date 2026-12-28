-- AI assistants (Meta's Muse, Claude) someone connected to their Shelf (server/assistants.js).
-- One row for each connection. The one-time code and the token are kept only as hashes, and
-- deleting the row ends the connection at once. Only the server reads or writes this table.
create table public.assistant_links (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  assistant text not null,
  redirect_uri text not null,
  code_challenge text not null,
  code_hash text,
  token_hash text unique,
  expires_at timestamptz not null,
  extra jsonb not null default '{}'::jsonb
);
create index assistant_links_email_idx on public.assistant_links (user_email);
create trigger assistant_links_updated before update on public.assistant_links for each row execute function public.set_updated_date();
alter table public.assistant_links enable row level security;
revoke all on public.assistant_links from anon, authenticated;
