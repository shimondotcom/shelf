# Supabase Auth email templates

Supabase Auth sends these emails itself (through Resend SMTP), so they live in the Supabase dashboard,
not in our functions. Copies are kept here for reference.

| File | Supabase dashboard template | Subject |
|---|---|---|
| `magic_link.html` | Authentication → Emails → **Magic Link** | `Your Shelf sign-in code: {{ .Token }}` |
| `confirm_signup.html` | Authentication → Emails → **Confirm signup** | `Welcome to Shelf: your code is {{ .Token }}` |

Login uses 6-digit codes (`signInWithOtp` + `verifyOtp`), so both templates show `{{ .Token }}`.
Existing users get Magic Link; first-time users get Confirm signup.
They were generated with the shared layout in `functions/shared/emailLayout.ts`.
