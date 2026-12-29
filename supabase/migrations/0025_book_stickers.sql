-- Stickers with a QR code (shelf.is/b/<code>), inside books that travel between street bookcases
-- (functions/shared/stickers.ts). A sticker isn't tied to a book until someone says which one it's
-- in. Anyone holding the book can scan it, so nothing here says who did.

create table public.book_stickers (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  code text not null unique,
  batch text,            -- which print run it was in
  title text,
  author text,
  isbn text,
  cover_image text,
  scans integer not null default 0,
  last_scanned_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create trigger book_stickers_updated before update on public.book_stickers for each row execute function public.set_updated_date();
alter table public.book_stickers enable row level security;
revoke all on public.book_stickers from anon, authenticated;

create table public.sticker_events (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  sticker_id text not null references public.book_stickers(id) on delete cascade,
  kind text not null,    -- named, taken, left
  bookcase_id text,      -- where it was left (bookcases.id)
  extra jsonb not null default '{}'::jsonb
);
create index sticker_events_sticker_idx on public.sticker_events (sticker_id, created_date);
create trigger sticker_events_updated before update on public.sticker_events for each row execute function public.set_updated_date();
alter table public.sticker_events enable row level security;
revoke all on public.sticker_events from anon, authenticated;
