# Shelf — notes for Claude

Shelf (https://shelf.is) lets friends lend and borrow physical books. Maintainer: Shimon ([@shimondotcom](https://github.com/shimondotcom)). Open source under AGPL-3.0.
Stack: React + Vite on **Vercel**, **Supabase** (Postgres, auth, storage), **Resend** email.

## Deploying
- Push to `main` → Vercel production deploy to shelf.is (project `shelf`, team `sir-s-projects3`, functions in `fra1`).
- Other branches get preview deployments (`shelf-git-<branch>-sir-s-projects3.vercel.app`), which are allowed sign-in redirect URLs.
- Run `npm run build` before pushing; it regenerates `server/functions/` and builds the app.

## Where to make changes
- **Frontend:** `src/`. Data access goes through `src/api/client.js`, a small entity/auth/functions client over Supabase (`api.entities.X.filter/list/get/create/update/delete`, `api.auth.*`, `api.functions.invoke`). Keep using that API instead of calling Supabase directly, unless there's a reason.
- **Languages:** the site is in English, Hebrew, Arabic (both right to left), Spanish, French, Hindi, Portuguese (Brazil) and Chinese (Simplified). English text is the key: wrap UI text in `t("…")` (or `tn` for counts, `rich` for text with links/bold) from `src/i18n`, and add the translation to **every** dictionary in `src/i18n/` (`he.js`, `ar.js`, …). Text the server writes (notifications, errors) goes in their `serverMessages`. `npm test` fails when one is missing; only admin pages may skip the languages other than Hebrew. Use `ms-/me-/ps-/pe-/start-/end-` and `text-start/text-end`, not left/right classes. `?lang=he` opens a page in Hebrew.
  - Without a saved choice the site opens in the browser's language. `LANGUAGES` in `src/i18n/index.jsx` lists them all, for the 🌐 menu and the profile.
  - A page in another language is marked `notranslate` (`loadLanguage`), so Chrome doesn't translate it a second time.
  - WhatsApp alert templates are only in English and Hebrew so far (each language needs Meta's approval); other languages get the English one.
- **Backend functions:** edit `functions/<name>.ts` (the source), then run `npm run port`. **Never edit `server/functions/*.js` by hand**; it's generated.
  - `Deno.env.get(...)` and `createClientFromRequest` work via the shim in `server/client.js`.
  - New functions are reachable at `POST /api/fn/<name>`. Functions that send bulk email or run on a schedule must be added to `INTERNAL_ONLY` in `server/access.js`.
- **Scheduled jobs:** schedules in `vercel.json` → `api/cron/[job].js` → mapping in `server/access.js` (`CRON_JOBS`). They only run in production when `CRONS_ENABLED=true`.
- **Waitlist trigger:** Postgres trigger `books_status_hook` → `POST /api/hooks/entity` (secret in `migration.settings`) → `server/extra/entityHook.js`.
- **Dewey (WhatsApp agent):** `server/agent/`. Invite links, joining and "what can I borrow" live in `functions/shared/invites.ts`, shared by the chat (`server/agent/invite.js`) and the website (`getInviteLink`). An invite link is `/join/<code>` (`api/join/[code].js`), which opens WhatsApp with the message typed in. `/s/<id>` is the private page of books Dewey links to, no sign-in, one device per link (`functions/shared/bookPage.ts`). A group's WhatsApp link joins at once; its web link still asks an admin. Never show other members a `@phone.shelf.is` address (`publicEmail`).
  - Replies are written in English inside `say(lang, "…")` and translated in `server/agent/he.js`, `ar.js`, …; `npm test` fails when one is missing. Commands are read in English and Hebrew where they are handled; for the other languages `server/agent/words.js` first turns them into the English, so a new command, or a word a reply tells people to write, needs a line there too.
- **Database:** Supabase project `shelf` (ref `uaxgvfogsennfnrrtvmr`, eu-central-1). Schema and RLS in `supabase/migrations/`.
  - Browser traffic uses the custom domain `https://auth.shelf.is` (`VITE_SUPABASE_URL`); server functions use the `supabase.co` URL (`SUPABASE_URL`). Both work. The auth `storageKey` is pinned in `src/api/client.js` so changing the URL doesn't sign users out.
  - Every table has `id text`, `created_date`, `updated_date`, `created_by`, plus an `extra jsonb` column for fields not yet promoted to real columns.
  - When adding a column, also add it to `lib/schema.js`.
  - People are linked by **email**, not user id (`owner_email`, `borrower_email`, …). `public.users` holds profiles; `auth_user_id` links to Supabase Auth.
  - `public.is_admin()` checks `users.role = 'admin'`.
- **Email:** Resend, from `hello@shelf.is`. Templates are inline HTML in the functions, plus the `email_templates` table. Sign-in codes are sent by Supabase Auth through Resend SMTP.
  - Emails go out in the recipient's language (`users.locale`, set at sign-up and in the profile): build them with `emailKit(await emailLang(api, to))` from `functions/shared/emailLanguage.ts` and add the text to **every** dictionary next to it (`emailHebrew.ts`, `emailArabic.ts`, …). `npm test` fails when one is missing.
  - The sign-in code emails come from `scripts/auth-emails.mjs` and must be pasted into the Supabase dashboard (`supabase/templates/README.md`).
- **Learning from Dewey's chats:** `handleMessage` records every message with Dewey's answer and its `kind` in `dewey_events` (`server/agent/learn.js`), scrubbed of contact details, links and codes, for 90 days. The Privacy page and Dewey's first notice (`firstNotice`) describe this, so change them together. Messages that connect a number to an account aren't recorded. `sendDeweyReport` emails admins a summary on Mondays.
- **WhatsApp alerts:** Dewey messages people about borrow requests, answers and due dates with `sendAlert` (`functions/shared/whatsappAlerts.ts`), next to the email for the same event. Only numbers connected to the account (`whatsapp_links`) that haven't texted STOP (`whatsapp_contacts`) get them.
  - People choose email, WhatsApp or both (`users.alert_channel`) in the profile (`setAlertChannel`) or by telling Dewey ("WhatsApp only"). Wherever `sendAlert` sits next to an email, pass its result to `alsoEmail`, which skips the email only for WhatsApp-only people whose alert really went out, and put `channelNote` in the email's footer. Deposit emails always go out.
  - Wording is in `whatsappTemplates.ts` (English and Hebrew). Meta approves each version: to change or add one, raise its `version`, deploy, then `POST /api/agent/templates` as an admin (`GET` shows approval status).
- **Billing (Shelf Plus):** Stripe, on only when `STRIPE_SECRET_KEY` is set (off = unlimited, for self-hosters). Limits and prices in `functions/shared/plans.ts`; Stripe calls in `functions/shared/stripe.ts` (no SDK); webhook `api/billing/webhook.js` writes `subscriptions`; AI photo scans are free on every plan but counted in `usage_events` for a daily fair-use cap (`DAILY_SCAN_CAP`); Plus is sold on groups. Gate new paid features with `planFor`.
- **WhatsApp numbers:** `whatsapp_links` (server-only) says which account a number belongs to; `users.phone_number` is just typed contact info, never trust it as identity. Web accounts connect at `/connect-whatsapp` (shown after sign-in) by sending Dewey a one-time code, handled in `server/agent/link.js`. The SQL function `link_whatsapp` joins a WhatsApp-only account into a web one by rewriting every `*_email` column, so new tables that name people by email are covered, but add any "only one per person" rule there.
- **Deposits:** for loans between people who aren't friends, on only when `DEPOSITS_ENABLED=true` and Stripe is set up. All rules and statuses are in `functions/shared/deposits.ts`. The borrower saves a card (Stripe Checkout in setup mode); the daily `deposits` job charges it only after the lender reports the book as not returned and the borrower doesn't answer for 7 days. `deposits` has no RLS policies: read it through `getMyDeposits`, change it through `depositAction`. The homepage mentions deposits only when `getPlatformStats` returns `deposits: true`, which follows the same switch. Ordinary loan emails add their deposit line with `depositNote`.
- **Past loans and ratings:** `functions/shared/history.ts` builds the history on the Lending page (`src/components/PastLoans.jsx`). The borrower rates the book (`rateBook`, kept as `book_rating` in `lending_history.extra`); the lender rates the borrower (`submitReview`, a `reviews` row). Only the two people in the loan see either.
- **Profile photo:** `users.avatar_url`, changed only through `setProfilePhoto` (`functions/shared/profilePhoto.ts`), which also deletes the old file. The browser crops and shrinks it first (`src/lib/squarePhoto.js`).
- **AI:** `server/llm.js` (Claude Sonnet via Vercel AI Gateway), used by `extractBooksFromShelf`.

## Secrets
All in Vercel env vars (see README). Never commit keys. `.env.local` is gitignored; `.env.example` lists the names.
