# Supabase Auth email templates

Supabase Auth sends these emails itself (through Resend SMTP), so they live in the Supabase dashboard,
not in our functions. Copies are kept here for reference.

| File | Supabase dashboard template | Subject |
|---|---|---|
| `magic_link.html` | Authentication → Emails → **Magic Link** | see below |
| `confirm_signup.html` | Authentication → Emails → **Confirm signup** | see below |

Login uses 6-digit codes (`signInWithOtp` + `verifyOtp`), so both templates show `{{ .Token }}`.
Existing users get Magic Link; first-time users get Confirm signup.
They are generated from the shared layout: edit `scripts/auth-emails.mjs`, run `npm run port && node scripts/auth-emails.mjs`,
then paste the files into the dashboard.

Each email is in Hebrew when the login's `language` is `he`, and in English otherwise. The subjects:

```
Magic Link:      {{ $he := false }}{{ if .Data.language }}{{ $he = eq .Data.language "he" }}{{ end }}{{ if $he }}קוד ההתחברות שלכם ל-Shelf: {{ .Token }}{{ else }}Your Shelf sign-in code: {{ .Token }}{{ end }}
Confirm signup:  {{ $he := false }}{{ if .Data.language }}{{ $he = eq .Data.language "he" }}{{ end }}{{ if $he }}ברוכים הבאים ל-Shelf: הקוד שלכם הוא {{ .Token }}{{ else }}Welcome to Shelf: your code is {{ .Token }}{{ end }}
```
