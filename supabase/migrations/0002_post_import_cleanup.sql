-- Run once after the Base44 data import (2026-12-02).
update books set cover_image = 'https://uaxgvfogsennfnrrtvmr.supabase.co/storage/v1/object/public/covers/migrated/' || regexp_replace(cover_image, '^.*/', '')
where cover_image like 'https://base44.app/api/apps/69dce11f21a53c36c64f1f25/files/%';
drop policy if exists "tmp_migrate_cover_upload" on storage.objects;
drop function if exists public.tmp_import_shelf(text, text, jsonb);
alter table public.books add column if not exists requires_approval boolean;
update public.books set requires_approval = (extra->>'requires_approval')::boolean, extra = extra - 'requires_approval' where extra ? 'requires_approval';
alter table public.users add column if not exists disabled boolean default false;
update public.users set disabled = coalesce((extra->>'disabled')::boolean,false), extra = extra - 'disabled' where extra ? 'disabled';
