-- What people send in about street bookcases: a photo, a new one, or that one is gone
-- (functions/shared/bookcaseReports.ts). It names who sent it, so only the server reads it.
create table public.bookcase_reports (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  bookcase_id text not null,
  kind text not null, -- photo, new, gone
  reporter_email text not null,
  reason text,
  place jsonb, -- a new one: address, city, lat, lng
  photo_path text, -- in the private bucket, until it's published
  photo text, -- its public address once published
  before jsonb, -- the photo it replaced
  verdict jsonb, -- what the AI made of it
  status text not null default 'waiting', -- waiting, approved, declined
  decided_by text, -- 'ai' or an admin's user id
  decided_at timestamptz,
  asked_at timestamptz, -- put to the admins on WhatsApp
  extra jsonb not null default '{}'::jsonb
);
create index bookcase_reports_status on public.bookcase_reports (status, created_date);
create index bookcase_reports_reporter on public.bookcase_reports (reporter_email, created_date);
create trigger bookcase_reports_updated before update on public.bookcase_reports for each row execute function public.set_updated_date();
alter table public.bookcase_reports enable row level security;
revoke all on public.bookcase_reports from anon, authenticated;

-- Photos that aren't published. Like "handover": private, no policies, short-lived links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('bookcases', 'bookcases', false, 10485760, array['image/jpeg']) on conflict do nothing;
