-- Which WhatsApp number belongs to which account.
--
-- users.phone_number is typed by hand and only a contact detail: anyone can type
-- anyone's number. whatsapp_links holds numbers proven by a message sent from that
-- phone, and is what Dewey trusts. One number per account, one account per number.
--
-- whatsapp_link_codes: one-time codes the website shows and the person sends to Dewey.
-- `phone` is set while Dewey waits for a "yes" from that number.
--
-- Both tables are server-only: row level security is on, with no policies.

create table public.whatsapp_links (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  phone text not null unique, -- E.164, "+972541234567"
  user_id text not null unique references public.users(id) on delete cascade,
  extra jsonb not null default '{}'::jsonb
);
create trigger whatsapp_links_updated before update on public.whatsapp_links for each row execute function public.set_updated_date();
alter table public.whatsapp_links enable row level security;

create table public.whatsapp_link_codes (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  code text not null unique,
  user_id text not null references public.users(id) on delete cascade,
  phone text,
  expires_at timestamptz not null,
  extra jsonb not null default '{}'::jsonb
);
create index whatsapp_link_codes_user_idx on public.whatsapp_link_codes (user_id);
create index whatsapp_link_codes_phone_idx on public.whatsapp_link_codes (phone);
create trigger whatsapp_link_codes_updated before update on public.whatsapp_link_codes for each row execute function public.set_updated_date();
alter table public.whatsapp_link_codes enable row level security;

-- Accounts that began on WhatsApp are already proven.
insert into public.whatsapp_links (phone, user_id)
select '+' || split_part(email, '@', 1), id from public.users where email ~ '^[0-9]+@phone\.shelf\.is$'
on conflict do nothing;

-- Moves everything from a WhatsApp-only account into a web account, then deletes the
-- WhatsApp-only one. People are linked by email, so this rewrites every email column.
create or replace function public.merge_phone_account(p_from text, p_to text) returns void
language plpgsql security definer set search_path = public as $$
declare
  src public.users; dst public.users; c record;
  src_lib text; dst_lib text;
begin
  select * into src from public.users where id = p_from for update;
  select * into dst from public.users where id = p_to for update;
  if src.id is null or dst.id is null or src.id = dst.id then raise exception 'merge: account not found'; end if;
  if src.email !~ '^[0-9]+@phone\.shelf\.is$' or dst.email ~ '@phone\.shelf\.is$' then
    raise exception 'merge: only a WhatsApp-only account can be merged into a web account';
  end if;

  -- One subscription per person: keep the live one, and never drop one that's being paid for.
  if exists (select 1 from subscriptions where lower(user_email) = lower(src.email) and status in ('active','trialing','past_due')) then
    if exists (select 1 from subscriptions where lower(user_email) = lower(dst.email) and status in ('active','trialing','past_due')) then
      raise exception 'merge: two_subscriptions';
    end if;
    delete from subscriptions where lower(user_email) = lower(dst.email);
  elsif exists (select 1 from subscriptions where lower(user_email) = lower(dst.email)) then
    delete from subscriptions where lower(user_email) = lower(src.email);
  end if;

  -- Dewey makes one shelf per account. If the web account has a shelf too, put the books on it.
  select id into dst_lib from libraries where lower(owner_email) = lower(dst.email) order by created_date limit 1;
  if dst_lib is not null and (select count(*) from libraries where lower(owner_email) = lower(src.email)) = 1 then
    select id into src_lib from libraries where lower(owner_email) = lower(src.email);
    for c in select k.table_name from information_schema.columns k join information_schema.tables t using (table_schema, table_name)
      where k.table_schema = 'public' and t.table_type = 'BASE TABLE' and k.column_name = 'library_id'
    loop
      execute format('update public.%I set library_id = $1 where library_id = $2', c.table_name) using dst_lib, src_lib;
    end loop;
    delete from libraries where id = src_lib;
  end if;

  delete from email_preferences where lower(email) = lower(src.email);

  for c in select k.table_name, k.column_name from information_schema.columns k join information_schema.tables t using (table_schema, table_name)
    where k.table_schema = 'public' and t.table_type = 'BASE TABLE' and k.table_name <> 'users' and k.data_type = 'text'
      and (k.column_name like '%\_email' or k.column_name in ('email', 'created_by', 'created_by_id'))
  loop
    if c.column_name = 'created_by_id' then
      execute format('update public.%I set created_by_id = $1 where created_by_id = $2', c.table_name) using dst.id, src.id;
    else
      execute format('update public.%I set %I = $1 where lower(%I) = lower($2)', c.table_name, c.column_name, c.column_name) using dst.email, src.email;
    end if;
  end loop;

  -- What two accounts could each have, but one can't: the same friend or group twice,
  -- a friendship or a request with themselves, two places in one queue.
  delete from connections where lower(requester_email) = lower(dst.email) and lower(recipient_email) = lower(dst.email);
  delete from lending_requests where lower(requester_email) = lower(dst.email) and lower(owner_email) = lower(dst.email) and status = 'pending';
  delete from connections x using (
    select id, row_number() over (
      partition by case when lower(requester_email) = lower(dst.email) then lower(recipient_email) else lower(requester_email) end
      order by (status = 'accepted') desc, created_date, id) n
    from connections where lower(dst.email) in (lower(requester_email), lower(recipient_email))
  ) d where d.id = x.id and d.n > 1;
  delete from group_memberships x using (
    select id, row_number() over (partition by group_id order by (status = 'active') desc, (role = 'admin') desc, created_date, id) n
    from group_memberships where lower(user_email) = lower(dst.email)
  ) d where d.id = x.id and d.n > 1;
  delete from waitlist x using (
    select id, row_number() over (partition by book_id order by created_date, id) n
    from waitlist where lower(email) = lower(dst.email)
  ) d where d.id = x.id and d.n > 1;

  delete from users where id = src.id;
  update users set full_name = coalesce(nullif(dst.full_name, ''), src.full_name),
    username = coalesce(nullif(dst.username, ''), src.username) where id = dst.id returning * into dst;
  update libraries set owner_name = dst.full_name, owner_username = dst.username where lower(owner_email) = lower(dst.email);
end $$;

-- Connects a proven number to an account, all or nothing. If the number has a
-- WhatsApp-only account, that is merged in; if it was on another web account, it moves.
-- Returns { merged, old_auth_user_id }: the caller deletes that leftover login.
create or replace function public.link_whatsapp(p_phone text, p_user_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare target public.users; owner public.users; merged boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('whatsapp:' || p_phone));
  select * into target from users where id = p_user_id for update;
  if target.id is null then raise exception 'link: account not found'; end if;

  select u.* into owner from users u left join whatsapp_links l on l.user_id = u.id
    where l.phone = p_phone or lower(u.email) = substr(p_phone, 2) || '@phone.shelf.is'
    order by (l.phone = p_phone) desc nulls last limit 1;

  if owner.id is not null and owner.id <> target.id then
    if owner.email ~ '^[0-9]+@phone\.shelf\.is$' then
      perform merge_phone_account(owner.id, target.id);
      merged := true;
    else
      update users set phone_number = null, phone_type = 'regular' where id = owner.id and phone_number = p_phone;
    end if;
  end if;

  delete from whatsapp_links where phone = p_phone or user_id = target.id;
  insert into whatsapp_links (phone, user_id) values (p_phone, target.id);
  update users set phone_number = p_phone, phone_type = 'whatsapp' where id = target.id;
  delete from whatsapp_link_codes where user_id = target.id or phone = p_phone;
  return jsonb_build_object('merged', merged, 'old_auth_user_id', case when merged then owner.auth_user_id end);
end $$;

revoke all on function public.merge_phone_account(text, text) from public, anon, authenticated;
revoke all on function public.link_whatsapp(text, text) from public, anon, authenticated;
grant execute on function public.link_whatsapp(text, text) to service_role;
