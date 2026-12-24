-- Books and libraries hold emails, addresses and who borrowed what, so signed-in people read
-- only their own directly. Everyone else's come through functions (getBook, getPublicShelf,
-- getFriendBooks), which leave those out.
drop policy if exists "books_select" on public.books;
create policy "books_select" on public.books for select to authenticated
  using (lower(created_by) = public.auth_email() or lower(owner_email) = public.auth_email() or public.is_admin());
drop policy if exists "libraries_select" on public.libraries;
create policy "libraries_select" on public.libraries for select to authenticated
  using (lower(owner_email) = public.auth_email() or public.is_admin());
drop policy if exists "email_templates_select" on public.email_templates;
create policy "email_templates_select" on public.email_templates for select to authenticated using (public.is_admin());

-- A book belongs to the owner of the library it's in, whatever the browser says.
create or replace function public.protect_book_library() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    if tg_op = 'INSERT' or new.library_id is distinct from old.library_id then
      select owner_email into new.owner_email from public.libraries where id = new.library_id and lower(owner_email) = public.auth_email();
      if not found then
        raise exception 'You can only add books to your own library' using errcode = '42501';
      end if;
    else
      new.owner_email = old.owner_email;
    end if;
    new.created_by = case when tg_op = 'INSERT' then public.auth_email() else old.created_by end;
  end if;
  return new;
end $$;

-- `extra` on a profile holds Dewey's conversation, invite codes and private links, which only
-- the server writes. The browser may only note that someone skipped connecting WhatsApp.
create or replace function public.protect_user_role() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    new.role = old.role;
    new.disabled = old.disabled;
    new.auth_user_id = old.auth_user_id;
    new.email = old.email;
    new.extra = old.extra || case when new.extra ? 'whatsapp_step_skipped_at'
      then jsonb_build_object('whatsapp_step_skipped_at', new.extra -> 'whatsapp_step_skipped_at') else '{}'::jsonb end;
  end if;
  return new;
end $$;

-- The borrower can read their own extension request, so keep only a hash of the lender's
-- one-click token (functions/handleExtensionRequest.ts). Links already emailed keep working.
update public.extension_requests set approval_token = encode(sha256(convert_to(approval_token, 'UTF8')), 'hex')
  where approval_token ~ '^[0-9a-f]{8}-';

-- Only pictures can be uploaded, up to 20 MB.
update storage.buckets set file_size_limit = 20971520,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif']
  where id = 'covers';

revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.notify_book_status_change() from public, anon, authenticated;
