-- Photos of where a book was left to be picked up (functions/shared/handoverPhoto.ts). They can
-- show someone's front door, so this bucket is private and has no policies: only the server reads
-- and writes it, and hands out links that stop working after an hour.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('handover', 'handover', false, 10485760, array['image/jpeg']) on conflict do nothing;
