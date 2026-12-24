-- Reviews are only written by submitReview (service role), which checks that the loan is real
-- and over. Signed-in people can still read the reviews they wrote or received.
drop policy if exists "reviews_insert" on public.reviews;
drop policy if exists "reviews_update" on public.reviews;
drop policy if exists "reviews_delete" on public.reviews;

-- A made-up loan would be a way around that check. From the browser, people can only record
-- a book they borrow themselves, as still out.
drop policy if exists "lending_history_insert" on public.lending_history;
create policy "lending_history_insert" on public.lending_history for insert to authenticated with check (
  public.is_admin()
  or (lower(borrower_email) = public.auth_email() and status = 'out' and returned_date is null)
);

-- Lenders mark a loan as returned from the browser. Who borrowed what, and the borrower's
-- rating of the book (kept in extra), stay as they were.
create or replace function public.protect_loan() returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    new.book_id = old.book_id;
    new.book_title = old.book_title;
    new.library_id = old.library_id;
    new.borrower_name = old.borrower_name;
    new.borrower_email = old.borrower_email;
    new.checked_out_date = old.checked_out_date;
    new.extra = old.extra;
  end if;
  return new;
end $$;
drop trigger if exists lending_history_protect on public.lending_history;
create trigger lending_history_protect before update on public.lending_history for each row execute function public.protect_loan();
