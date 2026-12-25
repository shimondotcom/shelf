-- What people are reading and which page they're on (functions/shared/reading.ts).
--
-- One row per book someone reads. book_id is set when it's a book on Shelf, their own or
-- one they borrowed; any other book is kept by title only. `held` means reading it is why
-- their own copy is marked "currently reading" (books.status = 'personal'), so finishing
-- it frees the copy again. `log` is the last page of each day: [{ "day", "page" }].
-- Row level security is on with no policies: only the server reads or writes this, and
-- only the reader sees it.

create table public.reading (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  book_id text,
  title text not null,
  author text,
  cover_image text,
  page integer,
  pages integer,
  status text not null default 'reading' check (status in ('reading', 'finished', 'stopped')),
  held boolean not null default false,
  log jsonb not null default '[]'::jsonb,
  read_at timestamptz not null default now(),
  finished_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index reading_email_idx on public.reading (user_email);
create trigger reading_updated before update on public.reading for each row execute function public.set_updated_date();
alter table public.reading enable row level security;
