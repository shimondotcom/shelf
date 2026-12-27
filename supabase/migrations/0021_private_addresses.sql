-- People never read another member's address straight from the database.
--
-- Rows about two people held both addresses, and created_by is whoever caused the row, often
-- the other one. So a row is readable by the person it is for, and the columns the site
-- doesn't need are refused (`hidden` in lib/schema.js lists the same ones). What the borrower
-- needs of their own requests comes from getMyRequests, without the owner's address.

drop policy if exists "lending_requests_select" on public.lending_requests;
create policy "lending_requests_select" on public.lending_requests for select to authenticated
  using (lower(owner_email) = public.auth_email() or public.is_admin());

drop policy if exists "guest_loans_select" on public.guest_loans;
create policy "guest_loans_select" on public.guest_loans for select to authenticated
  using (lower(owner_email) = public.auth_email() or public.is_admin());

-- The lender sees the reviews they wrote about borrowers. Everything else about ratings comes
-- from getLendingHistory and getMyRatings.
drop policy if exists "reviews_select" on public.reviews;
create policy "reviews_select" on public.reviews for select to authenticated
  using ((lower(reviewer_email) = public.auth_email() and coalesce(extra->>'about', 'borrower') <> 'lender')
    or public.is_admin());

-- The site reads these only through functions.
drop policy if exists "extension_requests_select" on public.extension_requests;
create policy "extension_requests_select" on public.extension_requests for select to authenticated using (public.is_admin());
drop policy if exists "group_memberships_select" on public.group_memberships;
create policy "group_memberships_select" on public.group_memberships for select to authenticated using (public.is_admin());
drop policy if exists "group_invitations_select" on public.group_invitations;
create policy "group_invitations_select" on public.group_invitations for select to authenticated using (public.is_admin());
drop policy if exists "group_join_requests_select" on public.group_join_requests;
create policy "group_join_requests_select" on public.group_join_requests for select to authenticated using (public.is_admin());

revoke select on public.connections from anon, authenticated;
grant select (id, created_date, updated_date, requester_email, requester_name, recipient_email, recipient_name, status, extra)
  on public.connections to authenticated;
revoke select on public.guest_loans from anon, authenticated;
grant select (id, created_date, updated_date, book_id, book_title, book_author, library_id, owner_email, owner_name, guest_name, guest_email, due_date, status, confirm_token, invited_at, recipient_confirmed_at, handed_over_at, returned_at, extra)
  on public.guest_loans to authenticated;
revoke select on public.lending_history from anon, authenticated;
grant select (id, created_date, updated_date, book_id, book_title, library_id, borrower_name, borrower_email, checked_out_date, returned_date, due_date, days_overdue, status, extra)
  on public.lending_history to authenticated;
revoke select on public.lending_requests from anon, authenticated;
grant select (id, created_date, updated_date, book_id, book_title, library_id, requester_email, requester_name, requester_phone, requester_phone_type, owner_email, owner_name, status, requested_date, due_date, notes, extra)
  on public.lending_requests to authenticated;
revoke select on public.notifications from anon, authenticated;
grant select (id, created_date, updated_date, recipient_email, type, title, message, book_id, book_title, borrower_email, borrower_name, reviewer_name, rating, rated, read, extra)
  on public.notifications to authenticated;
revoke select on public.reviews from anon, authenticated;
grant select (id, created_date, updated_date, lending_history_id, book_id, book_title, reviewer_email, reviewer_name, reviewee_email, reviewee_name, rating, condition_score, communication_score, returned_on_time, comment, extra)
  on public.reviews to authenticated;
revoke select on public.waitlist from anon, authenticated;
grant select (id, created_date, updated_date, book_id, book_title, library_id, name, email, notified, extra)
  on public.waitlist to authenticated;
