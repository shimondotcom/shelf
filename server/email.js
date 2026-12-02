// Resend helper used for Base44's Core.SendEmail replacement.
const FROM_ADDRESS = 'hello@shelf.is';

export async function sendEmail({ to, subject, html, fromName }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    body: JSON.stringify({ from: `${fromName || 'Shelf'} <${FROM_ADDRESS}>`, to, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${await res.text()}`);
  return res.json();
}
