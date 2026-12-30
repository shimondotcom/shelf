-- The line around a neighborhood, looked up on OpenStreetMap once, when someone starts sharing with
-- readers there (functions/shared/outlines.ts). Nothing about people in it. The id is the neighborhood's
-- middle, "lat,lng". Without a line there is none on OpenStreetMap; without looked_at, no answer yet.
-- The lines are © OpenStreetMap contributors, under the ODbL. Only the server reads it.
create table public.area_outlines (
  id text primary key,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  area text not null,
  lat double precision not null,
  lng double precision not null,
  osm_id text,
  line jsonb,
  tries integer not null default 0,
  looked_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create trigger area_outlines_updated before update on public.area_outlines for each row execute function public.set_updated_date();
alter table public.area_outlines enable row level security;
revoke all on public.area_outlines from anon, authenticated;
