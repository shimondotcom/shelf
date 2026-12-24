-- Dewey's WhatsApp alerts (borrow requests, answers, due dates).
--
-- whatsapp_contacts: one row per WhatsApp number that has written to Dewey, with the
--                    person it belongs to, when they last wrote, and whether they
--                    turned alerts off. Alerts only ever go to numbers in this table.
-- whatsapp_alerts:   one row per alert, so the same one is never sent twice.
-- Row level security is on with no policies: only the server reads or writes these.

create table public.whatsapp_contacts (
  id text primary key default replace(gen_random_uuid()::text,'-',''),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  address text not null,
  sender text not null,
  user_email text not null,
  lang text,
  last_inbound_at timestamptz not null default now(),
  stopped_at timestamptz,
  extra jsonb not null default '{}'::jsonb
);
create unique index whatsapp_contacts_address_key on public.whatsapp_contacts (address);
create index whatsapp_contacts_email_idx on public.whatsapp_contacts (user_email);
create trigger whatsapp_contacts_updated before update on public.whatsapp_contacts for each row execute function public.set_updated_date();
alter table public.whatsapp_contacts enable row level security;

create table public.whatsapp_alerts (
  id text primary key,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  created_by_id text,
  user_email text not null,
  kind text not null,
  message_sid text,
  extra jsonb not null default '{}'::jsonb
);
create trigger whatsapp_alerts_updated before update on public.whatsapp_alerts for each row execute function public.set_updated_date();
alter table public.whatsapp_alerts enable row level security;
