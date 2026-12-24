-- Dewey's conversations are kept in full, to learn from (server/agent/learn.js).
-- `said` now holds every message, `reply` what Dewey answered, and `wanted` the title
-- when nobody had the book. Phone numbers, emails, links and codes are still removed, and
-- rows are still deleted after 90 days. Only the server reads or writes this table.
alter table public.dewey_events add column if not exists reply text;
alter table public.dewey_events add column if not exists wanted text;
