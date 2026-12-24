-- A username is the address of someone's shelf (/shelf/<username>), so only one person can have it.
create unique index if not exists users_username_unique on public.users (lower(username)) where username <> '';

-- Emails link to a shelf by the username kept on the library. Keep that one current, so the
-- links don't go to whoever takes the old name.
create or replace function public.sync_library_username() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update libraries set owner_username = new.username where lower(owner_email) = lower(new.email);
  return null;
end $$;
revoke execute on function public.sync_library_username() from public, anon, authenticated;
drop trigger if exists users_sync_library_username on public.users;
create trigger users_sync_library_username after update of username on public.users
  for each row when (new.username is distinct from old.username) execute function public.sync_library_username();
