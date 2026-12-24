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

Each email is in the login's `language`, and in English when it has none. The script also writes the subjects here:

```
Magic Link:      {{ $l := "en" }}{{ if .Data.language }}{{ $l = .Data.language }}{{ end }}{{ if eq $l "he" }}קוד ההתחברות שלכם ל-Shelf: {{ .Token }}{{ else if eq $l "ar" }}رمز الدخول إلى Shelf: {{ .Token }}{{ else if eq $l "es" }}Tu código para entrar en Shelf: {{ .Token }}{{ else if eq $l "fr" }}Votre code de connexion à Shelf : {{ .Token }}{{ else if eq $l "hi" }}आपका Shelf साइन-इन कोड: {{ .Token }}{{ else if eq $l "pt" }}Seu código de acesso ao Shelf: {{ .Token }}{{ else if eq $l "zh" }}你的 Shelf 登录验证码：{{ .Token }}{{ else }}Your Shelf sign-in code: {{ .Token }}{{ end }}
Confirm signup:  {{ $l := "en" }}{{ if .Data.language }}{{ $l = .Data.language }}{{ end }}{{ if eq $l "he" }}ברוכים הבאים ל-Shelf: הקוד שלכם הוא {{ .Token }}{{ else if eq $l "ar" }}مرحبًا بك في Shelf: رمزك هو {{ .Token }}{{ else if eq $l "es" }}Te damos la bienvenida a Shelf: tu código es {{ .Token }}{{ else if eq $l "fr" }}Bienvenue sur Shelf : votre code est {{ .Token }}{{ else if eq $l "hi" }}Shelf में स्वागत है: आपका कोड {{ .Token }} है{{ else if eq $l "pt" }}Boas-vindas ao Shelf: seu código é {{ .Token }}{{ else if eq $l "zh" }}欢迎来到 Shelf：你的验证码是 {{ .Token }}{{ else }}Welcome to Shelf: your code is {{ .Token }}{{ end }}
```
