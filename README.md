# Shelf

Lend and borrow physical books with friends. Add your books (or snap a photo of your shelf), connect with friends or a lending group, and keep track of who has what.

The hosted version runs at **https://shelf.is**. This repository is the full source, licensed under the [GNU AGPL-3.0](LICENSE).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fshimondotcom%2Fshelf&env=VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,SUPABASE_URL,SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,RESEND_API_KEY,APP_URL,CRON_SECRET,DB_HOOK_SECRET&envDescription=Supabase%20keys%2C%20a%20Resend%20key%2C%20your%20app%20URL%20and%20two%20random%20secrets&envLink=https%3A%2F%2Fgithub.com%2Fshimondotcom%2Fshelf%2Fblob%2Fmain%2F.env.example)

## Stack

- **React + Vite** front end and **Vercel** serverless functions (`api/`)
- **Supabase**: Postgres with row-level security, sign-in (email code + Google), file storage (`covers` bucket)
- **Resend** for all email, including Supabase sign-in emails (via SMTP)
- **Claude** (through Vercel AI Gateway or the Anthropic API) to read book titles from shelf photos
- **Open Library** (free) or **ISBNdb** (if you set a key) for book details, and **Google Maps** to find neighborhoods and towns
- **Twilio** (optional) for Dewey, the WhatsApp/SMS librarian agent

## Run it locally

You need Node 20+ and a Supabase project (the free tier is fine).

```bash
git clone https://github.com/shimondotcom/shelf.git
cd shelf
npm install
cp .env.example .env.local   # fill in at least the Supabase values
npm run dev                  # http://localhost:5173
```

`npm run dev` serves the front end only. To run the backend functions in `api/` locally too, use the Vercel CLI: `npx vercel dev`.

Run the tests with `npm test` and the linter with `npm run lint`.

## Set up your own copy

1. **Supabase.** Create a project, then run the files in `supabase/migrations/` in order (SQL editor, or `supabase db push`).
   In `0003_book_status_hook.sql`, replace `https://shelf.is` with your deployment URL and `:hook_secret` with your `DB_HOOK_SECRET`.
   Under Authentication, turn on Email (6-digit code) and optionally Google, add your site URL to the redirect URLs,
   and paste the templates from `supabase/templates/` (see the README there). Point Auth SMTP at Resend if you want branded sign-in emails.
2. **Resend.** Verify a sending domain and create an API key. Shelf sends from `hello@shelf.is`; search the code for that address and change it to yours.
3. **Vercel.** Use the Deploy button above, or import the repo, and set the environment variables listed in [`.env.example`](.env.example).
   Set `CRONS_ENABLED=true` in production when you want the scheduled reminder emails to run.
4. **Billing (optional).** Without `STRIPE_SECRET_KEY` there are no plans or limits. shelf.is uses it to sell Shelf Plus: see `functions/shared/plans.ts` for the limits (photo scans are free on every plan, with a daily fair-use cap) and `api/billing/webhook.js` for the Stripe webhook setup.
5. **Make yourself an admin:** after signing in once, run `update public.users set role = 'admin' where email = 'you@example.com';`.

Branding (the shelf.is name, logo URLs in `index.html` and `public/manifest.json`, and email footers) is hard-coded for the hosted version. Change it for your own deployment.

## How the code is laid out

| Path | What it is |
|---|---|
| `src/` | The React app. `src/api/client.js` is the data client (`api.entities.*`, `api.auth`, `api.functions.invoke`) over Supabase. |
| `lib/entities.js`, `lib/schema.js` | Entity API (list / filter / get / create / update…) over Supabase, shared by browser and server. |
| `functions/*.ts` | Source of the backend functions. Edit these. |
| `server/functions/*.js` | Generated from the above by `npm run port` (runs automatically in `npm run build`). Don't edit by hand. |
| `server/client.js` | Server version of `createClientFromRequest`: auth, entities, service role, email, LLM. |
| `server/agent/` | Dewey, the texting agent (WhatsApp/SMS via Twilio). |
| `server/extra/` | Extra server functions: account deletion, owner-to-borrower email, waitlist hook. |
| `api/fn/[name].js` | `POST /api/fn/:name` runs a backend function. Bulk-email functions are blocked from browsers (`server/access.js`). |
| `api/cron/[job].js` | The scheduled jobs (schedules in `vercel.json`). Only run when `CRONS_ENABLED=true`. |
| `api/billing/webhook.js` | Stripe webhook for Shelf Plus (optional billing; limits in `functions/shared/plans.ts`). |
| `api/hooks/entity.js` | Called by a Postgres trigger when a book becomes available, to send waitlist emails. |
| `supabase/migrations/` | Database schema, access rules and triggers. |

## Contributing

Issues and pull requests are welcome. Please run `npm run build`, `npm test` and `npm run lint` before opening a PR,
and never commit keys: `.env*` files other than `.env.example` are gitignored.

## Security

If you find a security problem, please email hello@shelf.is instead of opening a public issue.

## License

Copyright © 2026 Ageless Industries, LLC. The hosted service at shelf.is is run by Ageless Industries, LLC.

[AGPL-3.0](LICENSE). You can use, change and self-host Shelf freely. If you run a modified version as a public service, you must share your changes under the same license.
