// Writes supabase/templates/*.html: the sign-in code emails that Supabase Auth sends.
// Run `npm run port` first, then paste each file into the Supabase dashboard (see
// supabase/templates/README.md).
//   node scripts/auth-emails.mjs
import { writeFileSync } from 'node:fs';
import { emailKit } from '../server/shared/emailLanguage.js';
import { COLORS as C, FONT_SANS, paragraph } from '../server/shared/emailLayout.js';

const emails = {
  magic_link: {
    en: { preheader: 'Enter this code on shelf.is to sign in. It expires soon.', eyebrow: 'Sign in', heading: 'Your Shelf sign-in code', intro: 'Enter this code on shelf.is to sign in.' },
    he: { preheader: 'הזינו את הקוד הזה ב-shelf.is כדי להתחבר. הוא יפוג בקרוב.', eyebrow: 'התחברות', heading: 'קוד ההתחברות שלכם ל-Shelf', intro: 'הזינו את הקוד הזה ב-shelf.is כדי להתחבר.' },
  },
  confirm_signup: {
    en: { preheader: 'Enter this code on shelf.is to finish creating your account.', eyebrow: 'Welcome to Shelf', heading: 'Confirm your email to get started', intro: 'Welcome to Shelf! Enter this code on shelf.is to finish creating your account.' },
    he: { preheader: 'הזינו את הקוד הזה ב-shelf.is כדי להשלים את פתיחת החשבון.', eyebrow: 'ברוכים הבאים ל-Shelf', heading: 'אשרו את האימייל כדי להתחיל', intro: 'ברוכים הבאים ל-Shelf! הזינו את הקוד הזה ב-shelf.is כדי להשלים את פתיחת החשבון.' },
  },
};

const shared = {
  en: {
    code: 'Your sign-in code',
    expires: 'The code expires soon and can only be used once.',
    ignore: "If you didn't try to sign in to Shelf, you can ignore this email. Nobody can get into your account without this code.",
    footer: 'This email was sent because someone entered this address on shelf.is.',
  },
  he: {
    code: 'קוד ההתחברות שלכם',
    expires: 'הקוד יפוג בקרוב ואפשר להשתמש בו פעם אחת בלבד.',
    ignore: 'אם לא ניסיתם להתחבר ל-Shelf, אפשר להתעלם מהאימייל הזה. אי אפשר להיכנס לחשבון שלכם בלי הקוד.',
    footer: 'האימייל הזה נשלח כי מישהו הזין את הכתובת הזו ב-shelf.is.',
  },
};

const codeBox = (label) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr><td align="center" bgcolor="${C.paper}" style="background:${C.paper};border:1px solid ${C.border};border-radius:14px;padding:22px 12px;">
    <div style="font-family:${FONT_SANS};font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${C.muted};margin:0 0 8px;">${label}</div>
    <div dir="ltr" style="font-family:'SFMono-Regular',Menlo,Consolas,'Courier New',monospace;font-size:36px;line-height:1.1;font-weight:700;letter-spacing:10px;color:${C.green};">{{ .Token }}</div>
  </td></tr>
</table>`;

const render = (lang, text) => emailKit(lang).renderEmail({
  appUrl: 'https://shelf.is',
  preheader: text.preheader,
  eyebrow: text.eyebrow,
  heading: text.heading,
  bodyHtml:
    paragraph(text.intro) +
    codeBox(shared[lang].code) +
    paragraph(shared[lang].expires, { muted: true, small: true }) +
    paragraph(shared[lang].ignore, { muted: true, small: true, margin: '0' }),
  footerNote: shared[lang].footer,
}).replace('<!--shelf:footer-->', '');

// .Data is the login's metadata; saveLanguage() in src/api/client.js keeps `language` there.
// Older logins don't have it, and they get English.
const isHebrew = '{{ $he := false }}{{ if .Data.language }}{{ $he = eq .Data.language "he" }}{{ end }}{{ if $he }}';

for (const [name, text] of Object.entries(emails)) {
  writeFileSync(new URL(`../supabase/templates/${name}.html`, import.meta.url),
    `${isHebrew}${render('he', text.he)}{{ else }}${render('en', text.en)}{{ end }}\n`);
}
