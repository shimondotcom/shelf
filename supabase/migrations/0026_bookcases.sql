-- Public street bookcases ("take a book, leave a book"), shown on /bookcases. They come from
-- OpenStreetMap (scripts/bookcases.mjs), so this table may be reused under its license, the ODbL,
-- and has nothing about people in it. A row is never deleted and its id never changes, because
-- printed stickers and links point to it: a bookcase that's gone gets gone = true.
-- Browsers read it through getBookcases.
create table public.bookcases (
  id text primary key,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  name text,
  name_he text,
  address text,
  address_he text,
  area text,
  area_he text,
  city text,
  city_he text,
  lat double precision not null,
  lng double precision not null,
  about text,
  hours text,
  website text,
  photo text,
  photo_credit text,
  photo_page text,
  source text not null,
  gone boolean not null default false,
  extra jsonb not null default '{}'::jsonb
);
create trigger bookcases_updated before update on public.bookcases for each row execute function public.set_updated_date();
alter table public.bookcases enable row level security;
revoke all on public.bookcases from anon, authenticated;
