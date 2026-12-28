import { createClientFromRequest } from '../server/client.js';
import { rateMessage } from '../server/agent/rate.js';
import { appendUnsubscribeLink, shouldSkipEmail } from "./shared/emailUnsubscribe.ts";
import { paragraph, strong } from "./shared/emailLayout.ts";
import { emailKit, userLang } from "./shared/emailLanguage.ts";
import { alertContact, hasInbox, sendAlert } from "./shared/whatsappAlerts.ts";
import { personName } from "./shared/groups.ts";
import { waiting } from "./shared/inviteOnly.ts";
import { asksDue, markAsked, waitingFor } from "./shared/ratingAsks.ts";
import { canSendNow, placesOf } from "./shared/shabbat.ts";

const MINUTE = 60 * 1000;

// Every ten minutes: a book came back, so each of the two people is asked once to rate the other
// (functions/shared/ratingAsks.ts). On WhatsApp if they get alerts there, else by email, never
// both, and not at night or on Shabbat. Their number is read in server/agent/rate.js.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const db = api.asServiceRole.entities;
    const now = new Date();
    let asked = 0;
    const due = await asksDue(db, now);
    for (const ask of due) {
      try {
        const [user] = await db.User.filter({ email: ask.me }, null, 1);
        // Without an account they can't rate anyone.
        const reachable = user && !user.disabled && !waiting(user) && !user.agent_state?.underage;
        if (reachable) {
          if (!canSendNow(await placesOf(db, ask.me), now)) continue;
          const sent = await send(api, ask, user, now);
          if (sent === 'later') continue;
          if (sent) asked++;
        }
        await markAsked(db, [ask, ...ask.also], now);
      } catch (e) {
        console.error('rating ask', e.message);
      }
    }
    return Response.json({ asked, due: due.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});

// In the middle of something else with Dewey, a number could be about that.
const busy = ({ pending, isbn_ask, isbn_title, unread_photo, shelf, hand, know, task, offer, browse, area_ask }: any = {}) =>
  !!(pending?.length || isbn_ask || isbn_title || unread_photo || shelf || hand || know || task || offer || browse || area_ask);

// true, false (they can't be reached), or 'later'.
async function send(api, ask, user, now) {
  const { User } = api.asServiceRole.entities;
  const rate = waitingFor(ask);
  const contact = await alertContact(api, ask.me);
  if (contact) {
    const quiet = now.getTime() - new Date(contact.last_inbound_at || 0).getTime();
    if (quiet < (busy(user.agent_state || {}) ? 60 : 5) * MINUTE) return 'later';
    const alerted = await sendAlert(api, ask.me, ask.role === 'lender' ? 'rate_borrower' : 'rate_lender', [rate.who, rate.title], {
      key: `rating_ask:${ask.loan.id}:${ask.role}`,
      recentText: (lang) => rateMessage(lang, rate),
    });
    if (alerted) {
      if (alerted === true) {
        // Read again: they may have written meanwhile.
        const { agent_state } = await User.get(user.id);
        await User.update(user.id, { agent_state: { ...agent_state, rate: { ...rate, at: Date.now(), last: true } } });
      }
      return true;
    }
  }
  if (!hasInbox(ask.me) || await shouldSkipEmail(api, ask.me, "transactional")) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}` },
    body: JSON.stringify(buildEmail({ email: ask.me, fullName: user.full_name, ask, kit: emailKit(userLang(user)) })),
  });
  if (!res.ok) console.error('rating ask email', res.status);
  return res.ok || 'later';
}

export function buildEmail({ email, fullName, ask, kit }) {
  const { t, subjectLine, renderEmail, greeting } = kit;
  const name = personName(ask.other.name, ask.other.email, t);
  const heading = t("How many stars would you give {name}?", { name });
  const bold = { name: strong(name), title: strong(ask.loan.book_title || "") };
  return {
    from: "Shelf <hello@shelf.is>", to: email, subject: subjectLine(heading),
    html: appendUnsubscribeLink(renderEmail({
      heading,
      bodyHtml: greeting(fullName) + paragraph(ask.role === 'lender'
        ? t("{name} returned your book {title}. You can rate {name} from 1 to 5 stars on your Lending page, under Past loans.", bold)
        : t("You returned {title} to {name}. You can rate {name} from 1 to 5 stars on your Lending page, under Past loans.", bold))
        + paragraph(t("{name} will see your rating. This is the only time we'll ask about this loan.", bold)),
      cta: { label: t("Go to my Lending page"), url: `${Deno.env.get("APP_URL") || "https://shelf.is"}/dashboard?tab=lending` },
    }), email),
  };
}
