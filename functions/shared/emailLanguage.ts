// Which language an email goes out in, and the text and layout helpers for it.
//
//   const { t, renderEmail, greeting } = emailKit(await emailLang(api, to));
//
// English text is the key, like on the website: t("Hi {name},", { name }). The Hebrew
// is in emailHebrew.ts, and "npm test" fails when a string has none. Values are
// inserted as they are, so escape them with esc() when the text goes into HTML.
import * as layout from "./emailLayout.ts";
import { translator } from "./emailText.ts";

// The language saved on a person's account ("locale", set at sign-up and in their profile).
export const userLang = (user) => (/^(he|iw)/i.test(user?.locale || "") ? "he" : "en");

// People without an account have no saved language, so an email that someone's action
// sends them (an invite, a loan) uses that person's language: pass them as `senderEmail`.
export async function emailLang(api, email, senderEmail = null) {
  try {
    for (const address of [email, senderEmail]) {
      if (!address) continue;
      const rows = await api.asServiceRole.entities.User.filter({ email: address.trim().toLowerCase() });
      if (rows[0]) return userLang(rows[0]);
    }
  } catch (e) {
    console.error("Email language lookup failed, using English:", e.message);
  }
  return "en";
}

export function emailKit(lang) {
  return {
    ...translator(lang),
    renderEmail: (opts) => layout.renderEmail({ ...opts, lang }),
    greeting: (name) => layout.greeting(name, lang),
    signoff: (line) => layout.signoff(line, lang),
    bookCard: (book) => layout.bookCard(book, lang),
    quote: (text, attribution = undefined) => layout.quote(text, attribution, lang),
    list: (items, ordered = false) => layout.list(items, ordered, lang),
  };
}
