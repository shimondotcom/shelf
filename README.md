# Shelf

Lend and borrow physical books with friends — https://shelf.is

Moved off Base44 on 2026-12-02. It now runs on:

- **Vercel** — the React app (Vite) and the backend functions (`api/`)
- **Supabase** — Postgres database, row-level security, sign-in (email code + Google), file storage (`covers` bucket)
- **Resend** — all email (from hello@shelf.is), including Supabase sign-in emails
- **Claude via Vercel AI Gateway** — reading book titles from shelf photos
- **ISBNdb** and **Google Maps** — book details and address search

## How it is put together

| Path | What it is |
|---|---|
| `src/` | The React app. `src/api/base44Client.js` keeps the old Base44 SDK shape (`base44.entities.*`, `auth`, `functions.invoke`) but talks to Supabase. |
| `lib/entities.js`, `lib/schema.js` | Base44-style entity API (list / filter / get / create / update…) over Supabase, shared by browser and server. |
| `base44/functions/*/entry.ts` | Source of the 57 backend functions (originally written for Base44). Edit these. |
| `server/functions/*.js` | Generated from the above by `npm run port` (runs automatically in `npm run build`). Don't edit by hand. |
| `server/base44.js` | Server version of `createClientFromRequest` — auth, entities, service role, email, LLM. |
| `server/extra/` | New server functions: account deletion, owner-to-borrower email, waitlist hook. |
| `api/fn/[name].js` | `POST /api/fn/:name` — runs a backend function. Bulk-email functions are blocked from browsers (`server/access.js`). |
| `api/cron/[job].js` | The 8 scheduled jobs (schedules in `vercel.json`). Only run when `CRONS_ENABLED=true`. |
| `api/hooks/entity.js` | Called by a Postgres trigger when a book becomes available → waitlist emails. |
| `supabase/migrations/` | Database schema, access rules and triggers. |

## Run locally

```
npm install
cp .env.example .env.local   # fill in values from Vercel → Settings → Environment Variables
npm run dev
```

## Environment variables (set in Vercel)

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`RESEND_API_KEY`, `ISBN_DB_API_KEY`, `GOOGLE_MAPS_API_KEY`, `CRON_SECRET`, `DB_HOOK_SECRET`,
`BASE44_APP_URL` (= https://shelf.is, used for links in emails), `CRONS_ENABLED` (production only).
