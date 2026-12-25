-- A library keeps the neighborhood or town its books are in, never an address. Only the server
-- writes it (functions/shared/area.ts), so nobody can move their pin around from the browser to
-- work out where others live. Admins use the website like everyone else, so this covers them too.
create or replace function public.protect_library_area() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.role() = 'authenticated' then
    if tg_op = 'INSERT' then
      new.address = null; new.lat = null; new.lng = null;
    else
      new.address = old.address; new.lat = old.lat; new.lng = old.lng;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists libraries_protect_area on public.libraries;
create trigger libraries_protect_area before insert or update on public.libraries
  for each row execute function public.protect_library_area();
