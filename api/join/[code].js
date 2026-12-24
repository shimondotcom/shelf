// GET /join/<code> — an invite link (functions/shared/invites.ts). Opens WhatsApp with the
// message to Dewey typed in. It's a page rather than a redirect, so the link has a preview
// in the chat it's shared in, and a button for phones that won't jump to WhatsApp by themselves.
import { createEntities } from '../../lib/entities.js';
import { admin } from '../../server/client.js';
import { joinPage } from '../../server/shared/invites.js';

const db = createEntities(admin);
const LOGO = 'https://uaxgvfogsennfnrrtvmr.supabase.co/storage/v1/object/public/covers/brand/logo.png';

const COPY = {
  en: {
    friend: (name) => `${name} invited you to Shelf`,
    group: (name) => `Join ${name} on Shelf`,
    plain: 'You\'re invited to Shelf',
    about: 'Borrow each other\'s books, right in WhatsApp. No app needed.',
    how: 'WhatsApp opens with a message ready. Press send and you\'re in.',
    button: 'Open WhatsApp',
  },
  he: {
    friend: (name) => `הזמנה ל-Shelf מ${/^[א-ת]/.test(name) ? '' : '-'}${name}`,
    group: (name) => `הצטרפות ל"${name}" ב-Shelf`,
    plain: 'הוזמנתם ל-Shelf',
    about: 'שואלים ספרים אחד מהשני, ישר ב-WhatsApp. בלי אפליקציה.',
    how: 'WhatsApp ייפתח עם הודעה מוכנה. שולחים אותה, וזהו.',
    button: 'פתיחת WhatsApp',
  },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function render({ locale, from, group, chatUrl }) {
  const c = COPY[locale];
  const title = esc(group ? c.group(group) : from ? c.friend(from) : c.plain);
  return `<!doctype html>
<html lang="${locale}" dir="${locale === 'he' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(c.about)}">
<meta property="og:image" content="${LOGO}">
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#f7f4ee;color:#1f2a24;text-align:center}
main{max-width:20rem;padding:2rem}
h1{font-size:1.5rem;font-weight:600;margin:0 0 .5rem}
p{margin:0 0 1.5rem;line-height:1.5;color:#5b665f}
a{display:inline-block;background:#3f7a55;color:#fff;text-decoration:none;font-weight:600;padding:.9rem 1.6rem;border-radius:.8rem}
@media(prefers-color-scheme:dark){body{background:#151a17;color:#f0ede6}p{color:#a5aea8}}
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>${esc(c.how)}</p>
<a id="open" href="${esc(chatUrl)}">${esc(c.button)}</a>
</main>
<script>location.href = document.getElementById('open').href;</script>
</body>
</html>`;
}

export async function GET(request) {
  const code = new URL(request.url).pathname.split('/').pop();
  try {
    const page = await joinPage(db, code);
    if (!page) return Response.redirect(new URL('/', request.url), 302);
    return new Response(render(page), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  } catch (e) {
    console.error('join page', e);
    return new Response('Something went wrong. Please try the link again.', { status: 500 });
  }
}
