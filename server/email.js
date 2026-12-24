// Resend helper behind Core.SendEmail.
const FROM_ADDRESS = 'hello@shelf.is';

// Phone-only accounts (signed up over WhatsApp) have a placeholder address on this
// domain. It receives no mail, so drop those recipients instead of bouncing.
const NO_MAIL_DOMAIN = '@phone.shelf.is';

export async function sendEmail({ to, subject, html, fromName }) {
  const recipients = (Array.isArray(to) ? to : [to]).filter((a) => !String(a || '').toLowerCase().endsWith(NO_MAIL_DOMAIN));
  if (recipients.length === 0) return { skipped: 'phone-only recipient' };
  to = Array.isArray(to) ? recipients : recipients[0];
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    body: JSON.stringify({ from: `${String(fromName || '').replace(/[<>"@,;:\\\r\n]/g, ' ').trim() || 'Shelf'} <${FROM_ADDRESS}>`, to, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}
