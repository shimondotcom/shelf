-- lib/entities.js writes `extra` with every new row. 0017 left it out, so no turn could be
-- saved and messages sent in a row were each answered on their own.
alter table public.dewey_turns add column if not exists extra jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
