-- Replaces Base44's two entity-triggered workflows ("Notify waitlist when book available",
-- "Notify Waitlist When Book Returned"). When a book's status changes to 'available',
-- Postgres calls the app's hook endpoint, which runs notifyWaitlist / notifyWaitlistNext.
-- Apply at cutover, once shelf.is points at Vercel. Replace :hook_secret with DB_HOOK_SECRET.
-- Self-hosting: also replace https://shelf.is with your own deployment URL.
create extension if not exists pg_net;
create schema if not exists migration;

create table if not exists migration.settings (key text primary key, value text not null);
insert into migration.settings (key, value) values
  ('hook_url', 'https://shelf.is/api/hooks/entity'),
  ('hook_secret', ':hook_secret')
on conflict (key) do update set value = excluded.value;
revoke all on migration.settings from anon, authenticated;

create or replace function public.notify_book_status_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare url text; secret text;
begin
  if new.status is distinct from old.status and new.status = 'available' then
    select value into url from migration.settings where key = 'hook_url';
    select value into secret from migration.settings where key = 'hook_secret';
    perform net.http_post(
      url := url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', secret),
      body := jsonb_build_object('table', 'books', 'old', to_jsonb(old), 'new', to_jsonb(new))
    );
  end if;
  return new;
end $$;

drop trigger if exists books_status_hook on public.books;
create trigger books_status_hook after update of status on public.books
for each row execute function public.notify_book_status_change();
