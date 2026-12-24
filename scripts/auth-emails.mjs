// Writes supabase/templates/*.html: the sign-in code emails that Supabase Auth sends.
// Run `npm run port` first, then paste each file into the Supabase dashboard (see
// supabase/templates/README.md).
//   node scripts/auth-emails.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { emailKit } from '../server/shared/emailLanguage.js';
import { translator } from '../server/shared/emailText.js';
import { COLORS as C, FONT_SANS, esc, paragraph } from '../server/shared/emailLayout.js';

// Every text of both emails, by language.
const TEXTS = {
  en: {
    signIn: { eyebrow: 'Sign in', heading: 'Your Shelf sign-in code', intro: 'Enter this code on shelf.is to sign in.' },
    welcome: { eyebrow: 'Welcome to Shelf', heading: 'Confirm your email to get started', intro: 'Welcome to Shelf! Enter this code on shelf.is to finish creating your account.' },
    code: 'Your sign-in code',
    expires: 'The code expires soon and can only be used once.',
    ignore: "If you didn't try to sign in to Shelf, you can ignore this email. Nobody can get into your account without this code.",
    footer: 'This email was sent because someone entered this address on shelf.is.',
  },
  he: {
    signIn: { eyebrow: 'התחברות', heading: 'קוד ההתחברות שלכם ל-Shelf', intro: 'הזינו את הקוד הזה ב-shelf.is כדי להתחבר.' },
    welcome: { eyebrow: 'ברוכים הבאים ל-Shelf', heading: 'אשרו את האימייל כדי להתחיל', intro: 'ברוכים הבאים ל-Shelf! הזינו את הקוד הזה ב-shelf.is כדי להשלים את פתיחת החשבון.' },
    code: 'קוד ההתחברות שלכם',
    expires: 'הקוד יפוג בקרוב ואפשר להשתמש בו פעם אחת בלבד.',
    ignore: 'אם לא ניסיתם להתחבר ל-Shelf, אפשר להתעלם מהאימייל הזה. אי אפשר להיכנס לחשבון שלכם בלי הקוד.',
    footer: 'האימייל הזה נשלח כי מישהו הזין את הכתובת הזו ב-shelf.is.',
  },
  ar: {
    signIn: { eyebrow: 'تسجيل الدخول', heading: 'رمز الدخول إلى Shelf', intro: 'أدخل هذا الرمز على shelf.is لتسجيل الدخول.' },
    welcome: { eyebrow: 'مرحبًا بك في Shelf', heading: 'أكّد بريدك الإلكتروني للبدء', intro: 'مرحبًا بك في Shelf! أدخل هذا الرمز على shelf.is لإكمال إنشاء حسابك.' },
    code: 'رمز الدخول',
    expires: 'تنتهي صلاحية الرمز قريبًا ويُستخدم مرة واحدة فقط.',
    ignore: 'إن لم تحاول الدخول إلى Shelf، فتجاهل هذا البريد. لا يمكن لأحد دخول حسابك دون هذا الرمز.',
    footer: 'أُرسل هذا البريد لأن أحدهم أدخل هذا العنوان على shelf.is.',
  },
  es: {
    signIn: { eyebrow: 'Iniciar sesión', heading: 'Tu código para entrar en Shelf', intro: 'Escribe este código en shelf.is para iniciar sesión.' },
    welcome: { eyebrow: 'Te damos la bienvenida', heading: 'Confirma tu correo para empezar', intro: '¡Te damos la bienvenida a Shelf! Escribe este código en shelf.is para terminar de crear tu cuenta.' },
    code: 'Tu código',
    expires: 'El código vence pronto y solo se puede usar una vez.',
    ignore: 'Si no intentaste entrar en Shelf, puedes ignorar este correo. Nadie puede entrar en tu cuenta sin este código.',
    footer: 'Este correo se envió porque alguien escribió esta dirección en shelf.is.',
  },
  fr: {
    signIn: { eyebrow: 'Connexion', heading: 'Votre code de connexion à Shelf', intro: 'Saisissez ce code sur shelf.is pour vous connecter.' },
    welcome: { eyebrow: 'Bienvenue sur Shelf', heading: 'Confirmez votre e-mail pour commencer', intro: 'Bienvenue sur Shelf ! Saisissez ce code sur shelf.is pour terminer la création de votre compte.' },
    code: 'Votre code de connexion',
    expires: "Le code expire bientôt et ne peut servir qu'une fois.",
    ignore: "Si vous n'avez pas essayé de vous connecter à Shelf, ignorez cet e-mail. Personne ne peut accéder à votre compte sans ce code.",
    footer: "Cet e-mail a été envoyé parce que quelqu'un a saisi cette adresse sur shelf.is.",
  },
  de: {
    signIn: { eyebrow: 'Anmelden', heading: 'Dein Anmeldecode für Shelf', intro: 'Gib diesen Code auf shelf.is ein, um dich anzumelden.' },
    welcome: { eyebrow: 'Willkommen bei Shelf', heading: 'Bestätige deine E-Mail-Adresse und leg los', intro: 'Willkommen bei Shelf! Gib diesen Code auf shelf.is ein, um dein Konto fertig einzurichten.' },
    code: 'Dein Anmeldecode',
    expires: 'Der Code läuft bald ab und gilt nur einmal.',
    ignore: 'Wenn du dich nicht bei Shelf anmelden wolltest, kannst du diese E-Mail ignorieren. Ohne diesen Code kommt niemand in dein Konto.',
    footer: 'Du bekommst diese E-Mail, weil jemand diese Adresse auf shelf.is eingegeben hat.',
  },
  hi: {
    signIn: { eyebrow: 'साइन इन', heading: 'आपका Shelf साइन-इन कोड', intro: 'साइन इन करने के लिए यह कोड shelf.is पर डालें।' },
    welcome: { eyebrow: 'Shelf में स्वागत है', heading: 'शुरू करने के लिए अपना ईमेल पक्का करें', intro: 'Shelf में स्वागत है! खाता बनाना पूरा करने के लिए यह कोड shelf.is पर डालें।' },
    code: 'आपका साइन-इन कोड',
    expires: 'यह कोड जल्द समाप्त हो जाएगा और सिर्फ़ एक बार इस्तेमाल हो सकता है।',
    ignore: 'अगर आपने Shelf में साइन इन करने की कोशिश नहीं की, तो इस ईमेल को अनदेखा करें। इस कोड के बिना कोई आपके खाते में नहीं जा सकता।',
    footer: 'यह ईमेल इसलिए भेजा गया क्योंकि किसी ने shelf.is पर यह पता डाला था।',
  },
  pt: {
    signIn: { eyebrow: 'Entrar', heading: 'Seu código de acesso ao Shelf', intro: 'Digite este código em shelf.is para entrar.' },
    welcome: { eyebrow: 'Boas-vindas ao Shelf', heading: 'Confirme seu e-mail para começar', intro: 'Boas-vindas ao Shelf! Digite este código em shelf.is para terminar de criar sua conta.' },
    code: 'Seu código de acesso',
    expires: 'O código expira em breve e só pode ser usado uma vez.',
    ignore: 'Se você não tentou entrar no Shelf, ignore este e-mail. Ninguém consegue entrar na sua conta sem este código.',
    footer: 'Este e-mail foi enviado porque alguém digitou este endereço em shelf.is.',
  },
  zh: {
    signIn: { eyebrow: '登录', heading: '你的 Shelf 登录验证码', intro: '请在 shelf.is 输入此验证码登录。' },
    welcome: { eyebrow: '欢迎来到 Shelf', heading: '确认邮箱，马上开始', intro: '欢迎来到 Shelf！请在 shelf.is 输入此验证码，完成账号创建。' },
    code: '你的登录验证码',
    expires: '验证码很快会失效，且只能使用一次。',
    ignore: '如果你没有尝试登录 Shelf，请忽略这封邮件。没有验证码，任何人都无法进入你的账号。',
    footer: '收到这封邮件，是因为有人在 shelf.is 输入了这个地址。',
  },
};
for (const [lang, texts] of Object.entries(TEXTS)) texts.tagline = translator(lang).t('Lend and borrow books with friends');

// .Data is the login's metadata; saveLanguage() in src/api/client.js keeps `language` there.
// Older logins don't have it, and they get English.
const LANG = '{{ $l := "en" }}{{ if .Data.language }}{{ $l = .Data.language }}{{ end }}';
const RTL = ['he', 'ar'];
const LTR = Object.keys(TEXTS).filter((lang) => !RTL.includes(lang));

// "{{ if eq $l "es" }}…{{ else if … }}…{{ else }}<the first language>{{ end }}"
const choose = (langs, text) => {
  const [first, ...rest] = langs;
  return `${rest.map((lang, i) => `{{ ${i ? 'else ' : ''}if eq $l "${lang}" }}${text(TEXTS[lang])}`).join('')}{{ else }}${text(TEXTS[first])}{{ end }}`;
};

const codeBox = (label) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr><td align="center" bgcolor="${C.paper}" style="background:${C.paper};border:1px solid ${C.border};border-radius:14px;padding:22px 12px;">
    <div style="font-family:${FONT_SANS};font-size:12px;font-weight:700;text-transform:uppercase;color:${C.muted};margin:0 0 8px;">${label}</div>
    <div dir="ltr" style="font-family:'SFMono-Regular',Menlo,Consolas,'Courier New',monospace;font-size:36px;line-height:1.1;font-weight:700;letter-spacing:10px;color:${C.green};">{{ .Token }}</div>
  </td></tr>
</table>`;

// The layout is written once per direction, with a [[mark]] where each text goes.
function render(kind, langs) {
  const text = { ...Object.fromEntries(['eyebrow', 'heading', 'intro'].map((k) => [k, (x) => x[kind][k]])),
    ...Object.fromEntries(['code', 'expires', 'ignore', 'footer', 'tagline'].map((k) => [k, (x) => x[k]])) };
  const html = emailKit(langs[0]).renderEmail({
    appUrl: 'https://shelf.is',
    preheader: '[[intro]]',
    eyebrow: '[[eyebrow]]',
    heading: '[[heading]]',
    bodyHtml:
      paragraph('[[intro]]') +
      '[[box]]' +
      paragraph('[[expires]]', { muted: true, small: true }) +
      paragraph('[[ignore]]', { muted: true, small: true, margin: '0' }),
    footerNote: '[[footer]]',
  });
  return html
    .replace('<!--shelf:footer-->', '')
    .replace(TEXTS[langs[0]].tagline, '[[tagline]]')
    // Spacing pulls joined Arabic and Hindi letters apart.
    .replace(/letter-spacing:[^;"]+;/g, '')
    .replace(`<html lang="${langs[0]}"`, '<html lang="{{ $l }}"')
    .replace('[[box]]', codeBox('[[code]]'))
    .replace(/\[\[(\w+)\]\]/g, (_, k) => choose(langs, (x) => esc(text[k](x))));
}

// Supabase allows 255 characters for a subject, so both emails share one short line.
const SUBJECT_WORDS = [
  [['he'], 'קוד כניסה'], [['ar'], 'رمز الدخول'], [['es', 'pt'], 'Código'], [['fr', 'de'], 'Code'],
  [['hi'], 'आपका कोड'], [['zh'], '验证码'],
];
const subject = `Shelf · {{$l:=print .Data.language}}${SUBJECT_WORDS.map(([langs, word], i) =>
  `{{${i ? 'else ' : ''}if eq $l ${langs.map((lang) => `"${lang}"`).join(' ')}}}${word}`).join('')}{{else}}Sign-in code{{end}}: {{.Token}}`;
if (subject.length > 255) throw new Error(`The subject is ${subject.length} characters; Supabase allows 255.`);

const isRtl = `{{ if or ${RTL.map((lang) => `(eq $l "${lang}")`).join(' ')} }}`;
for (const [name, kind] of [['magic_link', 'signIn'], ['confirm_signup', 'welcome']]) {
  writeFileSync(new URL(`../supabase/templates/${name}.html`, import.meta.url),
    `${LANG}${isRtl}${render(kind, RTL)}{{ else }}${render(kind, LTR)}{{ end }}\n`);
}

const readme = new URL('../supabase/templates/README.md', import.meta.url);
writeFileSync(readme, readFileSync(readme, 'utf8').replace(/```\n[\s\S]*?```/,
  () => `\`\`\`\n${subject}\n\`\`\``));
