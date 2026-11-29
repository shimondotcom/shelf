# Shelf — Base44 service replacement map

Inventory taken from the app's own code on 2026-11-29. "Confirmed" = seen in source.
"Proposed" = a replacement suggestion, not something Shelf uses today.

## Confirmed dependencies (counts from source)

| Capability | What Shelf uses today | Volume |
|---|---|---|
| Data | 18 entity tables via `base44.entities.*` / `base44.asServiceRole.entities.*` | 191 service-role calls, ~70 client calls |
| Access control | Row-level security rules in each `base44/entities/*.jsonc` | 18 tables |
| Auth | Platform-owned: `auth.me`, `redirectToLogin`, `isAuthenticated`, `updateMe`, `logout`, `deleteMe` | 42 `me`, 15 `redirectToLogin`, 1 `deleteMe` |
| Backend logic | 58 backend functions (`base44/functions/*/entry.ts`, Deno) | 58 |
| Scheduling / triggers | 10 workflows: 8 scheduled, 2 entity-triggered, each calling a function | 10 |
| Email | Resend HTTP API (`api.resend.com`, `RESEND_API_KEY`) + `integrations.Core.SendEmail` | 26 Resend calls, 2 SendEmail |
| AI | `integrations.Core.InvokeLLM` (shelf-photo book extraction) | 1 call site |
| File upload | `integrations.Core.UploadFile` (book covers) + `CreateFileSignedUrl` | 3 files |
| Hosted media | Covers/brand images on `media.base44.com` | 1+ URLs |
| Analytics | `base44.analytics.track` | a few events |
| Frontend | React 18 + Vite + Tailwind + shadcn, ~30 pages, 60+ components | — |

## External services already independent of Base44 (keep as-is)

- **Resend** — transactional + digest email (`RESEND_API_KEY`)
- **ISBNdb** — book metadata lookup (`ISBN_DB_API_KEY`, `api2.isbndb.com`)
- **Google Maps** — geocoding and address autocomplete (`GOOGLE_MAPS_API_KEY`)
- **QR generation** — `api.qrserver.com`
- **WhatsApp deep links** — `wa.me`
- `BASE44_APP_URL` is only used to build absolute links in emails; replace with the app's own URL.

## Replacement map

### 1. Database — 18 tables
**Today:** Base44 entities; `Book`, `Library`, `LendingRequest`, `LendingHistory`, `Waitlist`, `Notification`, `NotificationQueue`, `Connection`, `Review`, `GuestLoan`, `ExtensionRequest`, `LendingGroup`, `GroupMembership`, `GroupInvitation`, `GroupJoinRequest`, `EmailPreference`, `EmailTemplate`, `User`.
**Replacement:** Postgres — Supabase, Neon, or plain RDS + Prisma/Drizzle.
**Notes:** keep `id` as UUID, keep `created_date`/`updated_date`/`created_by_id` as columns; `created_by_id` maps to your auth provider's user id. Export each table as CSV from the app dashboard (Data → table → Export) and import. `User` cannot be exported.

### 2. Access control — RLS
**Today:** declarative rules per table in the entity schemas (owner email, admin role, subqueries on `Library.owner_email`).
**Replacement:** Postgres RLS policies (Supabase) or explicit checks in API routes.
**Notes:** the subquery rules (`library_id $in Library where owner_email = me`) become policy joins or a security-definer function. Every server route that currently uses `asServiceRole` intentionally bypasses RLS — keep that by using a service-role DB client there.

### 3. Authentication — accounts and sessions
**Today:** Base44-owned sign-up (emailed 6-digit code), password reset, Google/Microsoft/Facebook/Apple/SSO, `auth.me`.
**Replacement:** Clerk, Auth.js (NextAuth), or Supabase Auth.
**Notes:** password hashes and app-user rows cannot be exported, so **every user must set a password again** (or sign in with Google) on the new stack. Plan a one-time "set your password" invite campaign. Map Base44's `role: admin|user` onto your provider's metadata. 42 `auth.me` call sites collapse into one session hook.

### 4. Files and media
**Today:** `UploadFile` for book covers, `CreateFileSignedUrl` for private files, brand images on `media.base44.com`.
**Replacement:** S3, Cloudflare R2, or Supabase Storage, with signed URLs.
**Notes:** download existing cover files before the Base44 app is deleted and re-upload; rewrite stored URLs. Cover images are the only large asset class.

### 5. Backend functions — 58
**Today:** Deno functions invoked with `base44.functions.invoke(name, payload)` (55 call sites).
**Replacement:** one API route per function on Vercel / Cloudflare Workers / Supabase Edge Functions, or a single Node service.
**Notes:** group them rather than 58 endpoints: `lending` (lend/return/borrow/respond/extend), `groups` (create/join/invite/member/detail), `email` (all `send*`), `books` (lookup/create/bulk/extract/available), `social` (connections/suggestions), `misc` (geocode, unsubscribe). Shared helpers in `base44/shared/` (`groups.ts`, `isbndb.ts`, `emailUnsubscribe.ts`) port unchanged to TypeScript.

### 6. Scheduled jobs and triggers — 10 workflows
**Today:** 8 cron workflows (due-today, 48-hour, late, overdue, weekly digest, weekly new books, monthly add-friends nudge, monthly reading check-in) and 2 entity-triggered ones (waitlist notifications).
**Replacement:** Vercel Cron / GitHub Actions / Cloudflare Cron Triggers for the 8 schedules; Postgres triggers or the write path itself for the 2 entity triggers.
**Notes:** keep the same cadence and the same recipient-eligibility logic (`EmailPreference` check must move with them).

### 7. Email
**Today:** Resend already, plus Base44's `SendEmail` wrapper.
**Replacement:** Resend unchanged — just call `api.resend.com` directly from your routes.
**Notes:** the `EmailTemplate` table and `sendTemplatedEmail` already implement your own templating, so this is a straight port. Keep the unsubscribe token flow (`manageUnsubscribe`, `/unsubscribe/:token`) and the marketing-vs-transactional split.

### 8. AI
**Today:** one `InvokeLLM` call for shelf-photo book extraction.
**Replacement:** Anthropic Messages API (Claude) with an image input, or the AI SDK.
**Notes:** single call site — `extractBooksFromShelf`. Keep ISBNdb verification afterwards.

### 9. Analytics
**Today:** `base44.analytics.track`.
**Replacement:** PostHog or Plausible; same event names.
**Notes:** add a consent banner if you serve EU/UK visitors.

### 10. Hosting, routing, links
**Today:** Base44 hosting, `shelf.is` domain, absolute links built from `BASE44_APP_URL` / `shelf.base44.app`.
**Replacement:** Vercel/Netlify/Cloudflare Pages for the React app.
**Notes:** `shelf.is` can be repointed at the new host — do the DNS switch last, after a staging deploy is verified. Update every hard-coded `shelf.base44.app` link (16 occurrences) and email footer URLs.

## Suggested order

1. **Schema + data** — create the Postgres tables, import CSVs, verify row counts.
2. **Auth** — pick a provider, wire session, map roles, send password-setup invites.
3. **Storage** — move covers, rewrite URLs.
4. **API routes** — port the 58 functions group by group; start with read paths (`getPublicShelf`, `getFriendBooks`, `getBorrowedBooks`) to prove the stack.
5. **RLS policies** — mirror the entity rules before exposing write paths.
6. **Frontend SDK shim** — replace `@/api/base44Client` with your own client exposing `entities.*`, `auth.*`, `functions.invoke`, so the ~300 call sites stay untouched.
7. **Schedules and email** — move the 10 workflows to cron; confirm digests and reminders.
8. **Cutover** — staging on a temp domain, then repoint `shelf.is`, then unpublish Base44.

## Known risks

- **Account continuity:** users cannot be migrated with passwords; expect support load on first login.
- **`asServiceRole` breadth:** 191 privileged call sites — audit them as you port so the new service-role client isn't exposed to the browser.
- **Hard-coded links:** emails and QR codes pointing at `shelf.base44.app` will break at cutover.
- **Deleting the Base44 app is irreversible** — export code, CSVs, and cover files first.
