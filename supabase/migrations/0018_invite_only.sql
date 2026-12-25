-- While Shelf is invite-only, when someone joined decides whether they need an invite
-- (src/lib/inviteOnly.js), so only the server can set it.
create or replace function public.protect_user_role() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then
    new.role = old.role;
    new.disabled = old.disabled;
    new.auth_user_id = old.auth_user_id;
    new.email = old.email;
    new.created_date = old.created_date;
    new.extra = old.extra || case when new.extra ? 'whatsapp_step_skipped_at'
      then jsonb_build_object('whatsapp_step_skipped_at', new.extra -> 'whatsapp_step_skipped_at') else '{}'::jsonb end;
  end if;
  return new;
end $$;
