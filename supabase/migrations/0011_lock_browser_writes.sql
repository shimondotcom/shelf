-- These tables are only written by the functions in functions/ (service role), so signed-in
-- people get no direct writes: otherwise anyone could, for example, approve their own borrow
-- request or send someone a made-up notification.
drop policy if exists "lending_requests_insert" on public.lending_requests;
drop policy if exists "lending_requests_update" on public.lending_requests;
drop policy if exists "lending_requests_delete" on public.lending_requests;
drop policy if exists "extension_requests_insert" on public.extension_requests;
drop policy if exists "extension_requests_update" on public.extension_requests;
drop policy if exists "guest_loans_update" on public.guest_loans;
drop policy if exists "guest_loans_delete" on public.guest_loans;
drop policy if exists "lending_groups_insert" on public.lending_groups;
drop policy if exists "lending_groups_update" on public.lending_groups;
drop policy if exists "lending_groups_delete" on public.lending_groups;
drop policy if exists "group_join_requests_insert" on public.group_join_requests;
drop policy if exists "notifications_insert" on public.notifications;
drop policy if exists "notification_queue_insert" on public.notification_queue;
drop policy if exists "connections_insert" on public.connections;

-- Only the person who was asked can accept a friend request, and nobody can change who it's between.
drop policy if exists "connections_update" on public.connections;
create policy "connections_update" on public.connections for update to authenticated
  using (lower(recipient_email) = public.auth_email() or public.is_admin())
  with check (lower(recipient_email) = public.auth_email() or public.is_admin());

create or replace function public.protect_connection() returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    new.requester_email = old.requester_email;
    new.recipient_email = old.recipient_email;
  end if;
  return new;
end $$;
drop trigger if exists connections_protect on public.connections;
create trigger connections_protect before update on public.connections for each row execute function public.protect_connection();

-- People can't put books in someone else's library.
create or replace function public.protect_book_library() returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin()
    and (tg_op = 'INSERT' or new.library_id is distinct from old.library_id)
    and not exists (select 1 from public.libraries where id = new.library_id and lower(owner_email) = public.auth_email())
  then
    raise exception 'You can only add books to your own library' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists books_protect_library on public.books;
create trigger books_protect_library before insert or update on public.books for each row execute function public.protect_book_library();

-- As before, people can't make themselves admin; now they also can't re-enable a disabled
-- account or point their profile at another login.
create or replace function public.protect_user_role() returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    new.role = old.role;
    new.disabled = old.disabled;
    new.auth_user_id = old.auth_user_id;
  end if;
  return new;
end $$;
