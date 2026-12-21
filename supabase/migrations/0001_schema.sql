-- Shelf schema: tables, row-level security and triggers.

create extension if not exists pgcrypto;

create or replace function public.auth_email() returns text language sql stable as $$ select lower(coalesce(auth.jwt()->>'email','')) $$;

create or replace function public.set_updated_date() returns trigger language plpgsql as $$ begin new.updated_date = now(); return new; end $$;

create table public.books (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "library_id" text,
  "isbn" text,
  "title" text,
  "author" text,
  "description" text,
  "cover_image" text,
  "published_year" text,
  "publisher" text,
  "pages" double precision,
  "language" text,
  "subjects" jsonb,
  "edition" text,
  "binding" text,
  "status" text default 'available',
  "status_updated_at" timestamptz,
  "personal_rating" double precision,
  "personal_last_checkin" timestamptz,
  "owner_email" text,
  "borrower_email" text,
  "borrower_name" text,
  "due_date" date,
  "checked_out_date" date,
  "shared_group_ids" jsonb,
  "qr_code_id" text,
  extra jsonb not null default '{}'::jsonb
);

create trigger books_updated before update on public.books for each row execute function public.set_updated_date();

alter table public.books enable row level security;

create index on public.books (library_id);

create index on public.books (lower(owner_email::text));

create index on public.books (lower(borrower_email::text));

create table public.connections (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "requester_email" text,
  "requester_name" text,
  "recipient_email" text,
  "recipient_name" text,
  "status" text default 'pending',
  extra jsonb not null default '{}'::jsonb
);

create trigger connections_updated before update on public.connections for each row execute function public.set_updated_date();

alter table public.connections enable row level security;

create index on public.connections (lower(requester_email::text));

create index on public.connections (lower(recipient_email::text));

create table public.email_preferences (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "email" text,
  "marketing_unsubscribed" boolean default false,
  "all_unsubscribed" boolean default false,
  "unsubscribed_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger email_preferences_updated before update on public.email_preferences for each row execute function public.set_updated_date();

alter table public.email_preferences enable row level security;

create index on public.email_preferences (lower(email::text));

create table public.email_templates (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "key" text,
  "name" text,
  "subject" text,
  "html_body" text,
  "description" text,
  "variables" jsonb,
  extra jsonb not null default '{}'::jsonb
);

create trigger email_templates_updated before update on public.email_templates for each row execute function public.set_updated_date();

alter table public.email_templates enable row level security;

create index on public.email_templates (key);

create table public.extension_requests (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "book_id" text,
  "book_title" text,
  "library_id" text,
  "borrower_email" text,
  "borrower_name" text,
  "owner_email" text,
  "original_due_date" date,
  "requested_due_date" date,
  "reason" text,
  "status" text default 'pending',
  "requested_date" date,
  "approval_token" text,
  extra jsonb not null default '{}'::jsonb
);

create trigger extension_requests_updated before update on public.extension_requests for each row execute function public.set_updated_date();

alter table public.extension_requests enable row level security;

create index on public.extension_requests (book_id);

create index on public.extension_requests (library_id);

create index on public.extension_requests (lower(borrower_email::text));

create index on public.extension_requests (lower(owner_email::text));

create index on public.extension_requests (approval_token);

create table public.group_invitations (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "group_id" text,
  "group_name" text,
  "invited_email" text,
  "invited_name" text,
  "invited_by_email" text,
  "invited_by_name" text,
  "token" text,
  "status" text default 'pending',
  "accepted_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger group_invitations_updated before update on public.group_invitations for each row execute function public.set_updated_date();

alter table public.group_invitations enable row level security;

create index on public.group_invitations (group_id);

create index on public.group_invitations (lower(invited_email::text));

create index on public.group_invitations (lower(invited_by_email::text));

create index on public.group_invitations (token);

create table public.group_join_requests (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "group_id" text,
  "group_name" text,
  "requester_email" text,
  "requester_name" text,
  "message" text,
  "status" text default 'pending',
  "decided_by_email" text,
  "decided_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger group_join_requests_updated before update on public.group_join_requests for each row execute function public.set_updated_date();

alter table public.group_join_requests enable row level security;

create index on public.group_join_requests (group_id);

create index on public.group_join_requests (lower(requester_email::text));

create index on public.group_join_requests (lower(decided_by_email::text));

create table public.group_memberships (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "group_id" text,
  "group_name" text,
  "user_email" text,
  "user_name" text,
  "role" text default 'member',
  "status" text default 'active',
  "join_method" text,
  "invited_by_email" text,
  "joined_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger group_memberships_updated before update on public.group_memberships for each row execute function public.set_updated_date();

alter table public.group_memberships enable row level security;

create index on public.group_memberships (group_id);

create index on public.group_memberships (lower(user_email::text));

create index on public.group_memberships (lower(invited_by_email::text));

create table public.guest_loans (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "book_id" text,
  "book_title" text,
  "book_author" text,
  "library_id" text,
  "owner_email" text,
  "owner_name" text,
  "guest_name" text,
  "guest_email" text,
  "due_date" date,
  "status" text default 'invited',
  "confirm_token" text,
  "invited_at" timestamptz,
  "recipient_confirmed_at" timestamptz,
  "handed_over_at" timestamptz,
  "returned_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger guest_loans_updated before update on public.guest_loans for each row execute function public.set_updated_date();

alter table public.guest_loans enable row level security;

create index on public.guest_loans (book_id);

create index on public.guest_loans (library_id);

create index on public.guest_loans (lower(owner_email::text));

create index on public.guest_loans (lower(guest_email::text));

create index on public.guest_loans (confirm_token);

create table public.lending_groups (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "name" text,
  "description" text,
  "owner_email" text,
  "owner_name" text,
  "join_token" text,
  "join_link_active" boolean default true,
  "join_token_created_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger lending_groups_updated before update on public.lending_groups for each row execute function public.set_updated_date();

alter table public.lending_groups enable row level security;

create index on public.lending_groups (lower(owner_email::text));

create index on public.lending_groups (join_token);

create table public.lending_history (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "book_id" text,
  "book_title" text,
  "library_id" text,
  "borrower_name" text,
  "borrower_email" text,
  "checked_out_date" date,
  "returned_date" date,
  "due_date" date,
  "days_overdue" double precision,
  "status" text default 'out',
  extra jsonb not null default '{}'::jsonb
);

create trigger lending_history_updated before update on public.lending_history for each row execute function public.set_updated_date();

alter table public.lending_history enable row level security;

create index on public.lending_history (book_id);

create index on public.lending_history (library_id);

create index on public.lending_history (lower(borrower_email::text));

create table public.lending_requests (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "book_id" text,
  "book_title" text,
  "library_id" text,
  "requester_email" text,
  "requester_name" text,
  "requester_phone" text,
  "requester_phone_type" text,
  "owner_email" text,
  "owner_name" text,
  "status" text default 'pending',
  "requested_date" text,
  "due_date" date,
  "notes" text,
  extra jsonb not null default '{}'::jsonb
);

create trigger lending_requests_updated before update on public.lending_requests for each row execute function public.set_updated_date();

alter table public.lending_requests enable row level security;

create index on public.lending_requests (book_id);

create index on public.lending_requests (library_id);

create index on public.lending_requests (lower(requester_email::text));

create index on public.lending_requests (lower(owner_email::text));

create table public.libraries (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "name" text,
  "slug" text,
  "description" text,
  "address" text,
  "lat" double precision,
  "lng" double precision,
  "owner_email" text,
  "owner_name" text,
  "owner_username" text,
  "is_public" boolean default false,
  "visibility" text default 'friends_only',
  "cover_image" text,
  "category" text,
  extra jsonb not null default '{}'::jsonb
);

create trigger libraries_updated before update on public.libraries for each row execute function public.set_updated_date();

alter table public.libraries enable row level security;

create index on public.libraries (slug);

create index on public.libraries (lower(owner_email::text));

create table public.notifications (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "recipient_email" text,
  "type" text,
  "title" text,
  "message" text,
  "book_id" text,
  "book_title" text,
  "borrower_email" text,
  "borrower_name" text,
  "reviewer_email" text,
  "reviewer_name" text,
  "rating" double precision,
  "rated" boolean default false,
  "read" boolean default false,
  extra jsonb not null default '{}'::jsonb
);

create trigger notifications_updated before update on public.notifications for each row execute function public.set_updated_date();

alter table public.notifications enable row level security;

create index on public.notifications (lower(recipient_email::text));

create index on public.notifications (book_id);

create index on public.notifications (lower(borrower_email::text));

create index on public.notifications (lower(reviewer_email::text));

create table public.notification_queue (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "recipient_email" text,
  "category" text default 'digestible',
  "event_type" text,
  "payload" jsonb,
  "status" text default 'pending',
  "processed_at" timestamptz,
  extra jsonb not null default '{}'::jsonb
);

create trigger notification_queue_updated before update on public.notification_queue for each row execute function public.set_updated_date();

alter table public.notification_queue enable row level security;

create index on public.notification_queue (lower(recipient_email::text));

create table public.reviews (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "lending_history_id" text,
  "book_id" text,
  "book_title" text,
  "reviewer_email" text,
  "reviewer_name" text,
  "reviewee_email" text,
  "reviewee_name" text,
  "rating" double precision,
  "condition_score" double precision,
  "communication_score" double precision,
  "returned_on_time" boolean default true,
  "comment" text,
  extra jsonb not null default '{}'::jsonb
);

create trigger reviews_updated before update on public.reviews for each row execute function public.set_updated_date();

alter table public.reviews enable row level security;

create index on public.reviews (book_id);

create index on public.reviews (lower(reviewer_email::text));

create index on public.reviews (lower(reviewee_email::text));

create table public.users (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  email text,
  full_name text,
  role text not null default 'user',
  username text,
  bio text,
  avatar_url text,
  locale text,
  friends_nudge_last_sent_at timestamptz,
  friends_reminder_sent_at timestamptz,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  "phone_number" text,
  "phone_type" text default 'regular',
  "share_books_with_groups" boolean default true,
  extra jsonb not null default '{}'::jsonb
);

create trigger users_updated before update on public.users for each row execute function public.set_updated_date();

alter table public.users enable row level security;

create table public.waitlist (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  "book_id" text,
  "book_title" text,
  "library_id" text,
  "name" text,
  "email" text,
  "notified" boolean default false,
  extra jsonb not null default '{}'::jsonb
);

create trigger waitlist_updated before update on public.waitlist for each row execute function public.set_updated_date();

alter table public.waitlist enable row level security;

create index on public.waitlist (book_id);

create index on public.waitlist (library_id);

create index on public.waitlist (lower(email::text));

create unique index users_email_key on public.users (lower(email));

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.users where lower(email) = public.auth_email() and role = 'admin') $$;

-- Link a Supabase auth account to its migrated profile by email, or create a profile for new sign-ups.
create or replace function public.handle_new_auth_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.users set auth_user_id = new.id where lower(email) = lower(new.email) and auth_user_id is null;
  if not found then
    insert into public.users (email, full_name, auth_user_id, created_by)
    values (lower(new.email), coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.id, lower(new.email))
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

create policy "books_select" on public.books for select to authenticated using ((lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email() or status = 'available' or public.is_admin()));

create policy "books_insert" on public.books for insert to authenticated with check ((auth.uid() is not null));

create policy "books_update" on public.books for update to authenticated using ((lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin())) with check ((lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "books_delete" on public.books for delete to authenticated using ((lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "connections_insert" on public.connections for insert to authenticated with check ((lower(requester_email) = public.auth_email() or public.is_admin()));

create policy "connections_select" on public.connections for select to authenticated using ((lower(requester_email) = public.auth_email() or lower(recipient_email) = public.auth_email() or public.is_admin()));

create policy "connections_update" on public.connections for update to authenticated using ((lower(requester_email) = public.auth_email() or lower(recipient_email) = public.auth_email() or public.is_admin())) with check ((lower(requester_email) = public.auth_email() or lower(recipient_email) = public.auth_email() or public.is_admin()));

create policy "connections_delete" on public.connections for delete to authenticated using ((lower(requester_email) = public.auth_email() or lower(recipient_email) = public.auth_email() or public.is_admin()));

create policy "email_preferences_select" on public.email_preferences for select to authenticated using ((lower(email) = public.auth_email() or public.is_admin()));

create policy "email_preferences_insert" on public.email_preferences for insert to authenticated with check ((public.is_admin()));

create policy "email_preferences_update" on public.email_preferences for update to authenticated using ((public.is_admin())) with check ((public.is_admin()));

create policy "email_preferences_delete" on public.email_preferences for delete to authenticated using ((public.is_admin()));

create policy "email_templates_select" on public.email_templates for select to authenticated using (auth.uid() is not null);

create policy "email_templates_insert" on public.email_templates for insert to authenticated with check (public.is_admin());

create policy "email_templates_update" on public.email_templates for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "email_templates_delete" on public.email_templates for delete to authenticated using (public.is_admin());

create policy "extension_requests_select" on public.extension_requests for select to authenticated using ((lower(borrower_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "extension_requests_insert" on public.extension_requests for insert to authenticated with check ((auth.uid() is not null));

create policy "extension_requests_update" on public.extension_requests for update to authenticated using ((lower(borrower_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin())) with check ((lower(borrower_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "extension_requests_delete" on public.extension_requests for delete to authenticated using ((public.is_admin()));

create policy "group_invitations_select" on public.group_invitations for select to authenticated using ((lower(invited_email) = public.auth_email() or public.is_admin()));

create policy "group_invitations_insert" on public.group_invitations for insert to authenticated with check (public.is_admin());

create policy "group_invitations_update" on public.group_invitations for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "group_invitations_delete" on public.group_invitations for delete to authenticated using (public.is_admin());

create policy "group_join_requests_select" on public.group_join_requests for select to authenticated using ((lower(requester_email) = public.auth_email() or public.is_admin()));

create policy "group_join_requests_insert" on public.group_join_requests for insert to authenticated with check (lower(requester_email) = public.auth_email());

create policy "group_join_requests_update" on public.group_join_requests for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "group_join_requests_delete" on public.group_join_requests for delete to authenticated using (public.is_admin());

create policy "group_memberships_select" on public.group_memberships for select to authenticated using ((lower(user_email) = public.auth_email() or public.is_admin()));

create policy "group_memberships_insert" on public.group_memberships for insert to authenticated with check (public.is_admin());

create policy "group_memberships_update" on public.group_memberships for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "group_memberships_delete" on public.group_memberships for delete to authenticated using (public.is_admin());

create policy "guest_loans_select" on public.guest_loans for select to authenticated using ((lower(owner_email) = public.auth_email() or lower(guest_email) = public.auth_email() or public.is_admin()));

create policy "guest_loans_insert" on public.guest_loans for insert to authenticated with check (public.is_admin());

create policy "guest_loans_update" on public.guest_loans for update to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin())) with check ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "guest_loans_delete" on public.guest_loans for delete to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "lending_groups_select" on public.lending_groups for select to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "lending_groups_insert" on public.lending_groups for insert to authenticated with check (lower(owner_email) = public.auth_email());

create policy "lending_groups_update" on public.lending_groups for update to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin())) with check ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "lending_groups_delete" on public.lending_groups for delete to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "lending_history_select" on public.lending_history for select to authenticated using ((lower(borrower_email) = public.auth_email() or library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin()));

create policy "lending_history_insert" on public.lending_history for insert to authenticated with check ((auth.uid() is not null));

create policy "lending_history_update" on public.lending_history for update to authenticated using ((library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin())) with check ((library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin()));

create policy "lending_history_delete" on public.lending_history for delete to authenticated using ((public.is_admin()));

create policy "lending_requests_select" on public.lending_requests for select to authenticated using ((lower(requester_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "lending_requests_insert" on public.lending_requests for insert to authenticated with check ((auth.uid() is not null));

create policy "lending_requests_update" on public.lending_requests for update to authenticated using ((lower(requester_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin())) with check ((lower(requester_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "lending_requests_delete" on public.lending_requests for delete to authenticated using ((lower(requester_email) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "libraries_select" on public.libraries for select to authenticated using ((lower(owner_email) = public.auth_email() or is_public = true or public.is_admin()));

create policy "libraries_insert" on public.libraries for insert to authenticated with check ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "libraries_update" on public.libraries for update to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin())) with check ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "libraries_delete" on public.libraries for delete to authenticated using ((lower(owner_email) = public.auth_email() or public.is_admin()));

create policy "notifications_select" on public.notifications for select to authenticated using ((lower(recipient_email) = public.auth_email() or public.is_admin()));

create policy "notifications_insert" on public.notifications for insert to authenticated with check ((auth.uid() is not null));

create policy "notifications_update" on public.notifications for update to authenticated using ((lower(recipient_email) = public.auth_email() or public.is_admin())) with check ((lower(recipient_email) = public.auth_email() or public.is_admin()));

create policy "notifications_delete" on public.notifications for delete to authenticated using ((lower(recipient_email) = public.auth_email() or public.is_admin()));

create policy "notification_queue_select" on public.notification_queue for select to authenticated using (public.is_admin());

create policy "notification_queue_insert" on public.notification_queue for insert to authenticated with check (auth.uid() is not null);

create policy "notification_queue_update" on public.notification_queue for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "notification_queue_delete" on public.notification_queue for delete to authenticated using (public.is_admin());

create policy "reviews_select" on public.reviews for select to authenticated using ((lower(reviewer_email) = public.auth_email() or lower(reviewee_email) = public.auth_email() or public.is_admin()));

create policy "reviews_insert" on public.reviews for insert to authenticated with check ((lower(reviewer_email) = public.auth_email() or public.is_admin()));

create policy "reviews_update" on public.reviews for update to authenticated using ((lower(reviewer_email) = public.auth_email() or public.is_admin())) with check ((lower(reviewer_email) = public.auth_email() or public.is_admin()));

create policy "reviews_delete" on public.reviews for delete to authenticated using ((lower(reviewer_email) = public.auth_email() or public.is_admin()));

create policy "users_select" on public.users for select to authenticated using ((lower(email) = public.auth_email() or public.is_admin()));

create policy "users_update" on public.users for update to authenticated using ((lower(email) = public.auth_email() or public.is_admin())) with check ((lower(email) = public.auth_email() or public.is_admin()));

create policy "waitlist_insert" on public.waitlist for insert to authenticated with check ((lower(email) = public.auth_email() or public.is_admin()));

create policy "waitlist_select" on public.waitlist for select to authenticated using ((lower(email) = public.auth_email() or library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin()));

create policy "waitlist_update" on public.waitlist for update to authenticated using ((library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin())) with check ((library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin()));

create policy "waitlist_delete" on public.waitlist for delete to authenticated using ((lower(email) = public.auth_email() or library_id in (select id from public.libraries where lower(owner_email) = public.auth_email()) or public.is_admin()));

-- users can never promote themselves

create or replace function public.protect_user_role() returns trigger language plpgsql as $$
begin if new.role is distinct from old.role and not public.is_admin() and auth.role() = 'authenticated' then new.role = old.role; end if; return new; end $$;
create trigger users_protect_role before update on public.users for each row execute function public.protect_user_role();

-- Storage bucket for book covers and library images (public read, writes via server)
insert into storage.buckets (id, name, public) values ('covers','covers', true) on conflict do nothing;
