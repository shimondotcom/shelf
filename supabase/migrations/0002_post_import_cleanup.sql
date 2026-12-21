-- Promotes two fields from `extra` to real columns and drops one-time import helpers.
drop policy if exists "tmp_migrate_cover_upload" on storage.objects;
drop function if exists public.tmp_import_shelf(text, text, jsonb);
alter table public.books add column if not exists requires_approval boolean;
update public.books set requires_approval = (extra->>'requires_approval')::boolean, extra = extra - 'requires_approval' where extra ? 'requires_approval';
alter table public.users add column if not exists disabled boolean default false;
update public.users set disabled = coalesce((extra->>'disabled')::boolean,false), extra = extra - 'disabled' where extra ? 'disabled';
