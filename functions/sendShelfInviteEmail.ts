import { createClientFromRequest } from '../server/client.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, sectionTitle, subheading, coverGrid, divider, link, esc, escUrl } from "./shared/emailLayout.ts";
import { emailKit, emailLang } from "./shared/emailLanguage.ts";
import { friendInvite } from "./shared/invites.ts";
import { deweyEnabled } from "./shared/whatsapp.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const RESEND_FROM = "Shelf <hello@shelf.is>";

async function sendEmail({ to, subject, html }) {
  html = appendUnsubscribeLink(html, to);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to,
      subject,
      html,
    }),
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return res.json();
}

Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { to, sender_name, library_name, book_previews = [], total_books, available_books, shelf_url, invite_url } = await req.json();

    if (!to || !sender_name) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (await shouldSkipEmail(api, to, "marketing")) {
      return Response.json({ success: true, skipped: 'unsubscribed' });
    }

    // Someone without an account gets the invitation in the language of the friend inviting them.
    const me = await api.auth.me();
    const { t, subjectLine, renderEmail, list } = emailKit(await emailLang(api, to, me?.email));

    // Someone who has an account only needs to answer the friend request.
    const [account] = await api.asServiceRole.entities.User.filter({ email: String(to).trim().toLowerCase() }, null, 1);
    if (account) {
      const subject = subjectLine(t("{senderName} wants to be your friend on Shelf", { senderName: sender_name }));
      await sendEmail({
        to,
        subject,
        html: renderEmail({
          preheader: t("If you accept, you'll see each other's books."),
          eyebrow: t("Friend request"),
          heading: t("{senderName} wants to be your friend on Shelf", { senderName: sender_name }),
          bodyHtml: paragraph(t("If you accept, you'll see each other's books.")),
          cta: { label: t("Answer now"), url: `${Deno.env.get("APP_URL") || "https://shelf.is"}/friends` },
        }),
      });
      return Response.json({ success: true, subject });
    }

    // The button should send invitees into account creation + onboarding, not the
    // public shelf. Fall back to a /welcome route on the app if no invite_url given.
    const appUrlBase = Deno.env.get("APP_URL") || "https://shelf.is";
    const ctaUrl = invite_url || `${appUrlBase}/welcome?invite=1`;

    // The sender's own WhatsApp invite: whoever uses it gets an account and is connected.
    const whatsApp = me && deweyEnabled()
      ? await friendInvite(api.asServiceRole.entities, me).catch((e) => { console.error("WhatsApp invite link", e.message); return null; })
      : null;

    // Book cover grid (up to 6 books, 3 per row)
    let bookPreviewHtml = '';
    if (book_previews.length > 0) {
      const appUrl = Deno.env.get("APP_URL") || "https://shelf.is";
      const previewBooks = book_previews.slice(0, 6).map((book) => {
        // Ensure cover_image is an absolute URL for email clients
        let imageUrl = book.cover_image;
        if (imageUrl && !imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
          // If it's a relative path or CDN URL, make it absolute
          imageUrl = imageUrl.startsWith('/') ? appUrl + imageUrl : appUrl + '/' + imageUrl;
        }
        return { title: book.title, author: book.author, cover: imageUrl, url: ctaUrl };
      });
      bookPreviewHtml = sectionTitle(t("A few books on their shelf")) + coverGrid(previewBooks);
    }

    const subject = subjectLine(t("{senderName} invited you to browse their bookshelf on Shelf", { senderName: sender_name }));
    const appHome = Deno.env.get("APP_URL") || "https://shelf.is";

    const statCell = (value, label) => `
      <td width="50%" align="center" bgcolor="#E6EFE8" style="width:50%;background:#E6EFE8;border-radius:12px;padding:14px 8px;text-align:center;">
        <div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.1;font-weight:700;color:#1F4D3A;">${esc(value ?? 0)}</div>
        <div style="margin-top:4px;font-size:13px;color:#6B6257;">${label}</div>
      </td>`;
    const statsHtml = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 8px;border-collapse:separate;border-spacing:0;">
        <tr>${statCell(total_books, t("books total"))}<td width="12" style="width:12px;">&nbsp;</td>${statCell(available_books, t("available now"))}</tr>
      </table>`;

    const body = renderEmail({
      preheader: t("{senderName} is sharing their personal library with you. Create an account to browse and borrow.", { senderName: sender_name }),
      eyebrow: t("You’re invited"),
      heading: t("{senderName} invited you to browse their library", { senderName: sender_name }),
      bodyHtml:
        paragraph(t("{senderName} is sharing their personal library with you on Shelf. Create your account to browse their collection and borrow books!", { senderName: esc(sender_name) })) +
        statsHtml +
        bookPreviewHtml,
      cta: { label: t("Borrow from {senderName}'s shelf", { senderName: sender_name }), url: ctaUrl },
      ctaAlign: 'center',
      afterCtaHtml:
        (whatsApp ? paragraph(`${t("Rather use WhatsApp?")} ${link(t("Join by text"), whatsApp.url)}. ${t("Tap, press send, and you're connected. No app or password needed.")}`, { small: true, align: 'center', margin: '4px 0 0' }) : '') +
        divider() +
        subheading(t("Create your own shelf too")) +
        list([
          t("<strong>Add books with a photo.</strong> Lay a few face down and take one picture of the barcodes on the backs."),
          t("<strong>Discover new reads.</strong> Browse books from people you trust."),
          t("<strong>Start a group.</strong> Share books with your neighbors, book club or community."),
          t("<strong>You decide.</strong> Nobody borrows a book until you approve it."),
        ]) +
        paragraph(link(t("Create your account and add your first books →"), ctaUrl), { margin: '0' }),
      footerNote: `${t("You received this invitation because {senderName} wants to be your friend on Shelf.", { senderName: esc(sender_name) })}<br><a href="${escUrl(ctaUrl)}" style="color:#6B6257;text-decoration:underline;">${t("Create account")}</a> &nbsp;·&nbsp; <a href="${escUrl(appHome)}" style="color:#6B6257;text-decoration:underline;">${t("Learn more")}</a>`,
    });

    await sendEmail({ to, subject, html: body });

    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});