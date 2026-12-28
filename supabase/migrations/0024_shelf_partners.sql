-- Two people who live together can share one shelf (functions/shared/household.ts). Every book
-- keeps the owner it had, so when they stop sharing each keeps their own; while they share, both
-- see all the books, except hidden ones, and either can lend them.

create table public.shelf_partners (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  inviter_email text not null,
  invitee_email text not null,
  status text not null default 'pending', -- pending, accepted, declined, ended
  accepted_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create index shelf_partners_inviter_idx on public.shelf_partners (lower(inviter_email));
create index shelf_partners_invitee_idx on public.shelf_partners (lower(invitee_email));
create trigger shelf_partners_updated before update on public.shelf_partners for each row execute function public.set_updated_date();
alter table public.shelf_partners enable row level security;
revoke all on public.shelf_partners from anon, authenticated;

-- One partner each, and nobody shares with themselves, also when two accounts become one
-- (merge_phone_account rewrites the addresses here). The later one ends instead of failing.
create or replace function public.one_shelf_partner() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status in ('pending', 'accepted') then
    if lower(new.inviter_email) = lower(new.invitee_email) then
      new.status = 'ended';
    elsif new.status = 'accepted' then
      perform pg_advisory_xact_lock(hashtext('shelf_partners'));
      if exists (select 1 from shelf_partners p where p.id <> new.id and p.status = 'accepted'
        and (lower(p.inviter_email) in (lower(new.inviter_email), lower(new.invitee_email))
          or lower(p.invitee_email) in (lower(new.inviter_email), lower(new.invitee_email)))) then
        new.status = 'ended';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger shelf_partners_one before insert or update on public.shelf_partners for each row execute function public.one_shelf_partner();
revoke execute on function public.one_shelf_partner() from public, anon, authenticated;

-- The address of whoever the signed-in person shares a shelf with, or null.
create or replace function public.shelf_partner() returns text language sql stable security definer set search_path = public as $$
  select case when lower(inviter_email) = public.auth_email() then lower(invitee_email) else lower(inviter_email) end
  from public.shelf_partners
  where status = 'accepted' and public.auth_email() <> '' and public.auth_email() in (lower(inviter_email), lower(invitee_email))
  limit 1 $$;
revoke execute on function public.shelf_partner() from public, anon;
grant execute on function public.shelf_partner() to authenticated;

-- While a book is lent out by the one it doesn't belong to, or read by them. Null means the owner.
alter table public.books add column if not exists lent_by_email text, add column if not exists read_by_email text;

-- Both end with the loan or the reading, whoever marks it.
create or replace function public.end_book_use() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from 'checked_out' and new.lent_by_email is not null then
    new.lent_by_email = null;
    new.extra = coalesce(new.extra, '{}'::jsonb) - 'owner_name'; -- the lender's name, only for that loan
  end if;
  if new.status is distinct from 'personal' then
    new.read_by_email = null;
  end if;
  return new;
end $$;
create trigger books_shared_use before insert or update on public.books for each row execute function public.end_book_use();
revoke execute on function public.end_book_use() from public, anon, authenticated;

-- As in 0013, plus: a partner can change a book, but not move it to a shelf of their own.
create or replace function public.protect_book_library() returns trigger language plpgsql set search_path = public as $$
declare
  me text := public.auth_email();
begin
  if auth.role() = 'authenticated' then
    if tg_op = 'INSERT' then
      new.lent_by_email = null;
      new.read_by_email = null;
    else
      new.lent_by_email = old.lent_by_email;
      new.read_by_email = case when new.status = 'personal' and old.status is distinct from 'personal'
        then (case when lower(old.owner_email) = public.shelf_partner() then me end) else old.read_by_email end;
    end if;
    if not public.is_admin() then
      if tg_op = 'UPDATE' and lower(old.owner_email) = public.shelf_partner() then
        new.library_id = old.library_id;
        new.owner_email = old.owner_email;
      elsif tg_op = 'INSERT' or new.library_id is distinct from old.library_id then
        select owner_email into new.owner_email from public.libraries where id = new.library_id and lower(owner_email) = me;
        if not found then
          raise exception 'You can only add books to your own library' using errcode = '42501';
        end if;
      else
        new.owner_email = old.owner_email;
      end if;
      new.created_by = case when tg_op = 'INSERT' then me else old.created_by end;
    end if;
  end if;
  return new;
end $$;

-- What the partner reads and changes in the browser: the books that aren't hidden, the shelves
-- they're on, their waitlists and loans, and requests nobody has answered yet. After a yes, a
-- request belongs to the one who gave it.
drop policy if exists "books_select" on public.books;
create policy "books_select" on public.books for select to authenticated
  using (lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email()
    or (lower(owner_email) = (select public.shelf_partner()) and coalesce(extra->>'only_me', '') <> 'true')
    or public.is_admin());
drop policy if exists "books_update" on public.books;
create policy "books_update" on public.books for update to authenticated
  using (lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email()
    or (lower(owner_email) = (select public.shelf_partner()) and coalesce(extra->>'only_me', '') <> 'true')
    or public.is_admin())
  with check (lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email()
    or (lower(owner_email) = (select public.shelf_partner()) and coalesce(extra->>'only_me', '') <> 'true')
    or public.is_admin());

drop policy if exists "libraries_select" on public.libraries;
create policy "libraries_select" on public.libraries for select to authenticated
  using (lower(owner_email) in (public.auth_email(), (select public.shelf_partner())) or public.is_admin());

drop policy if exists "lending_requests_select" on public.lending_requests;
create policy "lending_requests_select" on public.lending_requests for select to authenticated
  using (lower(owner_email) = public.auth_email()
    or (lower(owner_email) = (select public.shelf_partner()) and status = 'pending')
    or public.is_admin());

drop policy if exists "waitlist_select" on public.waitlist;
create policy "waitlist_select" on public.waitlist for select to authenticated
  using (lower(email) = public.auth_email()
    or library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner())))
    or public.is_admin());
drop policy if exists "waitlist_update" on public.waitlist;
create policy "waitlist_update" on public.waitlist for update to authenticated
  using (library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner()))) or public.is_admin())
  with check (library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner()))) or public.is_admin());
drop policy if exists "waitlist_delete" on public.waitlist;
create policy "waitlist_delete" on public.waitlist for delete to authenticated
  using (lower(email) = public.auth_email()
    or library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner())))
    or public.is_admin());

-- A loan is kept with the shelf of whoever lent the book, so either can mark it returned.
drop policy if exists "lending_history_select" on public.lending_history;
create policy "lending_history_select" on public.lending_history for select to authenticated
  using (lower(borrower_email) = public.auth_email()
    or library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner())))
    or public.is_admin());
drop policy if exists "lending_history_update" on public.lending_history;
create policy "lending_history_update" on public.lending_history for update to authenticated
  using (library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner()))) or public.is_admin())
  with check (library_id in (select id from public.libraries where lower(owner_email) in (public.auth_email(), (select public.shelf_partner()))) or public.is_admin());
