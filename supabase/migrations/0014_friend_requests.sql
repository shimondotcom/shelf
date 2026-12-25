-- Friend requests are answered and removed only through functions (respondFriendRequest,
-- removeConnection). Whoever asked can't read the row until it's accepted, because it holds
-- the other person's address and their answer.
drop policy if exists "connections_update" on public.connections;
drop policy if exists "connections_delete" on public.connections;
drop policy if exists "connections_select" on public.connections;
create policy "connections_select" on public.connections for select to authenticated
  using (lower(recipient_email) = public.auth_email()
    or (lower(requester_email) = public.auth_email() and status = 'accepted')
    or public.is_admin());
