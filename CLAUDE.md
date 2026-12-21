# Shelf — notes for Claude

Shelf (https://shelf.is) lets friends lend and borrow physical books. Maintainer: Shimon ([@shimondotcom](https://github.com/shimondotcom)). Open source under AGPL-3.0.
Moved off Base44 on 2026-12-02. Stack: React + Vite on **Vercel**, **Supabase** (Postgres, auth, storage), **Resend** email.

## Deploying
- Push to `main` → Vercel production deploy to shelf.is (project `shelf`, team `sir-s-projects3`, functions in `fra1`).
- Other branches get preview deployments (`shelf-git-<branch>-sir-s-projects3.vercel.app`), which are allowed sign-in redirect URLs.
- Run `npm run build` before pushing; it regenerates `server/functions/` and builds the app.

## Where to make changes
- **Frontend:** `src/`. Data access goes through `src/api/base44Client.js`, a Base44-SDK-compatible wrapper over Supabase (`base44.entities.X.filter/list/get/create/update/delete`, `base44.auth.*`, `base44.functions.invoke`). Keep using that API instead of calling Supabase directly, unless there's a reason.
- **Backend functions:** edit `base44/functions/<name>/entry.ts` (the source), then run `npm run port`. **Never edit `server/functions/*.js` by hand**; it's generated.
  - `Deno.env.get(...)` and `createClientFromRequest` work via the shim in `server/base44.js`.
  - New functions are reachable at `POST /api/fn/<name>`. Functions that send bulk email or run on a schedule must be added to `INTERNAL_ONLY` in `server/access.js`.
- **Scheduled jobs:** schedules in `vercel.json` → `api/cron/[job].js` → mapping in `server/access.js` (`CRON_JOBS`). They only run in production when `CRONS_ENABLED=true`.
- **Waitlist trigger:** Postgres trigger `books_status_hook` → `POST /api/hooks/entity` (secret in `migration.settings`) → `server/extra/entityHook.js`.
- **Database:** Supabase project `shelf` (ref `uaxgvfogsennfnrrtvmr`, eu-central-1). Schema and RLS in `supabase/migrations/`.
  - Browser traffic uses the custom domain `https://auth.shelf.is` (`VITE_SUPABASE_URL`); server functions use the `supabase.co` URL (`SUPABASE_URL`). Both work. The auth `storageKey` is pinned in `src/api/base44Client.js` so changing the URL doesn't sign users out.
  - Every table has `id text`, `created_date`, `updated_date`, `created_by`, plus an `extra jsonb` column for fields not yet promoted to real columns.
  - When adding a column, also add it to `lib/schema.js`.
  - People are linked by **email**, not user id (`owner_email`, `borrower_email`, …). `public.users` holds profiles; `auth_user_id` links to Supabase Auth.
  - RLS mirrors the old Base44 rules; `public.is_admin()` checks `users.role = 'admin'`.
- **Email:** Resend, from `hello@shelf.is`. Templates are inline HTML in the functions, plus the `email_templates` table. Sign-in codes are sent by Supabase Auth through Resend SMTP.
- **Billing (Shelf Plus):** Stripe, on only when `STRIPE_SECRET_KEY` is set (off = unlimited, for self-hosters). Limits and prices in `base44/shared/plans.ts`; Stripe calls in `base44/shared/stripe.ts` (no SDK); webhook `api/billing/webhook.js` writes `subscriptions`; AI photo scans are counted in `usage_events`. Gate new paid features with `planFor`.
- **AI:** `server/llm.js` (Claude Sonnet via Vercel AI Gateway), used by `extractBooksFromShelf`.

## Secrets
All in Vercel env vars (see README). Never commit keys. `.env.local` is gitignored; `.env.example` lists the names.
