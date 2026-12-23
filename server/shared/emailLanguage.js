import * as layout from "./emailLayout.js";
import { translator } from "./emailText.js";
const userLang = (user) => /^(he|iw)/i.test(user?.locale || "") ? "he" : "en";
async function emailLang(api, email, senderEmail = null) {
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
function emailKit(lang) {
  return {
    ...translator(lang),
    renderEmail: (opts) => layout.renderEmail({ ...opts, lang }),
    greeting: (name) => layout.greeting(name, lang),
    signoff: (line) => layout.signoff(line, lang),
    bookCard: (book) => layout.bookCard(book, lang),
    quote: (text, attribution = void 0) => layout.quote(text, attribution, lang),
    list: (items, ordered = false) => layout.list(items, ordered, lang)
  };
}
export {
  emailKit,
  emailLang,
  userLang
};
