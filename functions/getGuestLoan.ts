import { createClientFromRequest } from '../server/client.js';
import { claimUrl, withCode, withLender } from "./shared/loanLinks.ts";
import { emailLang } from "./shared/emailLanguage.ts";
import { deweyEnabled } from "./shared/whatsapp.ts";

// Public lookup for the receipt-confirmation page: the long random token from
// the email is the only credential, and we return just the fields the page shows.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const { token } = await req.json();

    if (!token || typeof token !== 'string' || !token.trim()) {
      return Response.json({ error: 'Missing confirmation code.' }, { status: 400 });
    }

    const loans = await api.asServiceRole.entities.GuestLoan.filter({ confirm_token: token.trim() });
    if (!loans[0]) {
      return Response.json({ error: 'This confirmation link is not valid.' }, { status: 404 });
    }

    const loan = await withLender(api.asServiceRole.entities, loans[0]);

    // For someone whose account is a WhatsApp number: Dewey moves the loan to it.
    const open = deweyEnabled() && !loan.claimed_at && loan.status !== 'returned';
    const whatsapp_url = open ? claimUrl({ ...loan, ...await withCode(api.asServiceRole.entities, loan), owner_name: loan.owner_name }, await emailLang(api, loan.guest_email, loan.owner_email)) : null;

    return Response.json({
      loan: {
        whatsapp_url,
        id: loan.id,
        book_title: loan.book_title,
        book_author: loan.book_author || null,
        guest_name: loan.guest_name || null,
        owner_name: loan.owner_name || null,
        due_date: loan.due_date || null,
        status: loan.status || 'invited',
        recipient_confirmed_at: loan.recipient_confirmed_at || null,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});