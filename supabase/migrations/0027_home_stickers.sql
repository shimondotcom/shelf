-- The other kind of book sticker, "This book belongs to:", for books people own
-- (functions/shared/homeStickers.ts). kind: 'street' or 'home'. book_id: which book a home sticker
-- is in; when that book leaves its owner's shelf, the sticker can be used again.
alter table public.book_stickers
  add column kind text not null default 'street',
  add column book_id text references public.books(id) on delete set null;
create index book_stickers_book_idx on public.book_stickers (book_id) where book_id is not null;

-- Someone found a book that isn't theirs. What they wrote is only for the owner, and is deleted
-- after 30 days.
create table public.sticker_finds (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  sticker_id text not null references public.book_stickers(id) on delete cascade,
  owner_email text not null,
  place text not null,                   -- shelf (a public one), else
  message text,
  contact text,
  status text not null default 'open',   -- open, keep (the owner wants it back)
  extra jsonb not null default '{}'::jsonb
);
create index sticker_finds_sticker_idx on public.sticker_finds (sticker_id, created_date);
create trigger sticker_finds_updated before update on public.sticker_finds for each row execute function public.set_updated_date();
alter table public.sticker_finds enable row level security;
revoke all on public.sticker_finds from anon, authenticated;
