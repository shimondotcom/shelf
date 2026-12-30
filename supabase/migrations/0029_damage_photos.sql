-- Photos of a lent book before the loan and of its damage after (functions/shared/damage.ts). Like
-- "handover": private, no policies, only the server reads and writes it, and links stop working after an hour.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('damage', 'damage', false, 10485760, array['image/jpeg']) on conflict do nothing;
