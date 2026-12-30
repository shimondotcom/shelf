// GET /join/<code> — an invite link (functions/shared/invites.ts), or a book lent to someone by their
// phone number (functions/shared/loanLinks.ts). Opens WhatsApp with the
// message to Dewey typed in. It's a page rather than a redirect, so the link has a preview
// in the chat it's shared in, and a button for phones that won't jump to WhatsApp by themselves.
import { createEntities } from '../../lib/entities.js';
import { admin } from '../../server/client.js';
import { joinPage } from '../../server/shared/invites.js';
import { loanPage } from '../../server/shared/loanLinks.js';

const db = createEntities(admin);
// public/preview.png: also reads well cropped to a small square, as WhatsApp shows it.
const PREVIEW = `${process.env.APP_URL || 'https://shelf.is'}/preview.png`;

const COPY = {
  en: {
    loan: (name) => `${name} lent you a book`,
    friend: (name) => `${name} invited you to Shelf`,
    group: (name) => `Join ${name} on Shelf`,
    plain: 'You\'re invited to Shelf',
    about: 'Borrow each other\'s books, right in WhatsApp. No app needed.',
    how: 'WhatsApp opens with a message ready. Press send and you\'re in.',
    button: 'Open WhatsApp',
  },
  he: {
    loan: (name) => `השאלה חדשה: ספר מ${/^[א-ת]/.test(name) ? '' : '-'}${name}`,
    friend: (name) => `הזמנה ל-Shelf מ${/^[א-ת]/.test(name) ? '' : '-'}${name}`,
    group: (name) => `הצטרפות ל"${name}" ב-Shelf`,
    plain: 'הוזמנתם ל-Shelf',
    about: 'שואלים ספרים אחד מהשני, ישר ב-WhatsApp. בלי אפליקציה.',
    how: 'WhatsApp ייפתח עם הודעה מוכנה. שולחים אותה, וזהו.',
    button: 'פתיחת WhatsApp',
  },
  ar: {
    loan: (name) => `أعارك ${name} كتابًا`,
    friend: (name) => `دعاك ${name} إلى Shelf`,
    group: (name) => `انضم إلى ${name} على Shelf`,
    plain: 'أنت مدعو إلى Shelf',
    about: 'استعيروا الكتب بعضكم من بعض عبر WhatsApp. بلا تطبيق.',
    how: 'سيُفتح WhatsApp ومعه رسالة جاهزة. اضغط إرسال وينتهي الأمر.',
    button: 'فتح WhatsApp',
  },
  es: {
    loan: (name) => `${name} te prestó un libro`,
    friend: (name) => `${name} te invitó a Shelf`,
    group: (name) => `Únete a ${name} en Shelf`,
    plain: 'Tienes una invitación a Shelf',
    about: 'Préstense libros por WhatsApp. Sin instalar nada.',
    how: 'WhatsApp se abre con un mensaje listo. Pulsa enviar y ya está.',
    button: 'Abrir WhatsApp',
  },
  fr: {
    loan: (name) => `${name} vous a prêté un livre`,
    friend: (name) => `${name} vous invite sur Shelf`,
    group: (name) => `Rejoignez ${name} sur Shelf`,
    plain: 'Vous êtes invité sur Shelf',
    about: 'Empruntez-vous des livres, directement sur WhatsApp. Sans application.',
    how: 'WhatsApp s\'ouvre avec un message prêt. Appuyez sur envoyer, c\'est tout.',
    button: 'Ouvrir WhatsApp',
  },
  de: {
    loan: (name) => `${name} hat dir ein Buch geliehen`,
    friend: (name) => `${name} lädt dich zu Shelf ein`,
    group: (name) => `Mach bei ${name} auf Shelf mit`,
    plain: 'Du bist zu Shelf eingeladen',
    about: 'Leiht euch gegenseitig Bücher, direkt in WhatsApp. Ganz ohne App.',
    how: 'WhatsApp öffnet sich mit einer fertigen Nachricht. Tipp auf Senden, und du bist dabei.',
    button: 'WhatsApp öffnen',
  },
  hi: {
    loan: (name) => `${name} ने आपको एक किताब उधार दी है`,
    friend: (name) => `${name} ने आपको Shelf पर बुलाया है`,
    group: (name) => `Shelf पर ${name} से जुड़ें`,
    plain: 'आपको Shelf पर बुलाया गया है',
    about: 'WhatsApp पर ही एक-दूसरे की किताबें उधार लें। किसी ऐप की ज़रूरत नहीं।',
    how: 'WhatsApp तैयार संदेश के साथ खुलेगा। भेजें दबाएँ, बस हो गया।',
    button: 'WhatsApp खोलें',
  },
  pt: {
    loan: (name) => `${name} emprestou um livro para você`,
    friend: (name) => `${name} convidou você para o Shelf`,
    group: (name) => `Entre em ${name} no Shelf`,
    plain: 'Você recebeu um convite para o Shelf',
    about: 'Peguem livros emprestados uns com os outros, direto no WhatsApp. Sem app.',
    how: 'O WhatsApp abre com uma mensagem pronta. Toque em enviar e pronto.',
    button: 'Abrir WhatsApp',
  },
  zh: {
    loan: (name) => `${name} 借给你一本书`,
    friend: (name) => `${name} 邀请你加入 Shelf`,
    group: (name) => `加入 Shelf 上的 ${name}`,
    plain: '你收到了 Shelf 的邀请',
    about: '直接在 WhatsApp 上互相借书。不需要下载应用。',
    how: 'WhatsApp 会打开并备好一条消息。点发送就行。',
    button: '打开 WhatsApp',
  },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function render({ locale, from, lender, group, photo, chatUrl }) {
  const c = COPY[locale] || COPY.en;
  const title = esc(lender ? c.loan(lender) : group ? c.group(group) : from ? c.friend(from) : c.plain);
  return `<!doctype html>
<html lang="${locale}" dir="${['he', 'ar'].includes(locale) ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(c.about)}">
<meta property="og:image" content="${esc(photo || PREVIEW)}">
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
    const page = (await loanPage(db, code)) || (await joinPage(db, code));
    if (!page) return Response.redirect(new URL('/', request.url), 302);
    return new Response(render(page), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  } catch (e) {
    console.error('join page', e);
    return new Response('Something went wrong. Please try the link again.', { status: 500 });
  }
}
