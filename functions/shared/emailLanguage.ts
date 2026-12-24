// Which language an email goes out in, and the text and layout helpers for it.
//
//   const { t, renderEmail, greeting } = emailKit(await emailLang(api, to));
//
// English text is the key, like on the website: t("Hi {name},", { name }). The translations
// are in emailHebrew.ts, emailArabic.ts and so on, and "npm test" fails when one is missing
// (only the admins' report may skip the languages other than Hebrew). Values are
// inserted as they are, so escape them with esc() when the text goes into HTML.
import * as layout from "./emailLayout.ts";
import { EMAIL_LANGS, translator } from "./emailText.ts";

// The language saved on a person's account ("locale", set at sign-up and in their profile).
export function userLang(user) {
  const code = String(user?.locale || "").slice(0, 2).toLowerCase().replace("iw", "he");
  return EMAIL_LANGS.includes(code) ? code : "en";
}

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
