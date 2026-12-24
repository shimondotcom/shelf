-- What each message to Dewey led to, so we can see what he gets wrong (server/agent/learn.js).
--
-- `said` is only filled for messages he didn't understand and books nobody had, with
-- phone numbers, emails and links removed. Rows are deleted after 90 days.
-- Row level security is on with no policies: only the server reads or writes this.

create table public.dewey_events (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  kind text not null,
  lang text,
  said text,
  extra jsonb not null default '{}'::jsonb
);
create index dewey_events_created_idx on public.dewey_events (created_date);
create index dewey_events_email_idx on public.dewey_events (user_email);
create trigger dewey_events_updated before update on public.dewey_events for each row execute function public.set_updated_date();
alter table public.dewey_events enable row level security;
