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

Each email is in the login's `language`, and in English when it has none. Both share this subject, which the script
writes here (Supabase allows 255 characters):

```
Shelf · {{$l:=print .Data.language}}{{if eq $l "he"}}קוד כניסה{{else if eq $l "ar"}}رمز الدخول{{else if eq $l "es" "pt"}}Código{{else if eq $l "fr"}}Votre code{{else if eq $l "hi"}}आपका कोड{{else if eq $l "zh"}}验证码{{else}}Sign-in code{{end}}: {{.Token}}
```
