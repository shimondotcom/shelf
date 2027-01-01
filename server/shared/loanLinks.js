import { letInByFriend } from "./inviteOnly.js";
import { connectionsOf, joinLink, newCode } from "./invites.js";
import { userLang } from "./emailLanguage.js";
import { normEmail, publicName } from "./groups.js";
import { countryOf } from "./nudges.js";
import { deweyEnabled, deweyNumber } from "./whatsapp.js";
import { sendAlert } from "./whatsappAlerts.js";
const same = (a, b) => !!a && normEmail(a) === normEmail(b);
function readLoanCode(text) {
  const m = String(text || "").toUpperCase().match(/(?:^|[^A-Z0-9])LOAN-([A-HJKMNP-Z2-9]{8})(?![A-Z0-9])/);
  return m ? `LOAN-${m[1]}` : null;
}
const KEEPS_ZERO = /* @__PURE__ */ new Set(["39"]);
function fullNumber(raw, own = "") {
  const typed = String(raw || "").trim();
  if (!/^[+\d\s().\-\u200e\u200f\u2010-\u2015\u202a-\u202e\u2066-\u2069]+$/.test(typed)) return null;
  const digits = typed.replace(/\D/g, "");
  const fits = (d) => /^[1-9]\d{7,14}$/.test(d) ? `+${d}` : null;
  if (/^\W*\+/.test(typed)) return fits(digits.replace(/^9720/, "972"));
  if (digits.startsWith("00")) return fits(digits.slice(2));
  const country = countryOf(own);
  if (/^05\d{8}$/.test(digits) && (!country || country === "1")) return fits(`972${digits.slice(1)}`);
  if (digits.length > 10) return digits.startsWith("0") ? country ? fits(country + digits.slice(1)) : null : fits(digits);
  if (!country || digits.length < 7) return null;
  if (country === "1") return /^[2-9]\d{9}$/.test(digits) ? `+1${digits}` : null;
  return fits(country + (KEEPS_ZERO.has(country) ? digits : digits.replace(/^0/, "")));
}
async function typedNumber(entities, user, raw) {
  if (!deweyEnabled()) return { error: "WhatsApp is not available for this account." };
  const mine = (await entities.WhatsappLink.filter({ user_id: user.id })).map((l) => l.phone);
  const phone = fullNumber(raw, mine[0] || user.phone_number);
  if (!phone) return { error: "That number doesn't look right. Start it with + and the country code." };
  if (mine.includes(phone)) return { error: "That's your own number." };
  return { phone };
}
const CLAIM = {
  en: "Hi Dewey! I have a book from {name}. My code is {code}",
  he: "\u05D4\u05D9\u05D9 \u05D3\u05D9\u05D5\u05D0\u05D9! \u05D9\u05E9 \u05D0\u05E6\u05DC\u05D9 \u05E1\u05E4\u05E8 \u05D1\u05D4\u05E9\u05D0\u05DC\u05D4 \u05DE\u05D0\u05EA {name}. \u05D4\u05E7\u05D5\u05D3 \u05E9\u05DC\u05D9: {code}",
  ar: "\u0645\u0631\u062D\u0628\u0627 \u062F\u064A\u0648\u064A! \u0644\u062F\u064A \u0643\u062A\u0627\u0628 \u0645\u0646 {name}. \u0631\u0645\u0632\u064A: {code}",
  es: "\xA1Hola, Dewey! Tengo un libro de {name}. Mi c\xF3digo es {code}",
  fr: "Bonjour Dewey ! J'ai un livre de {name}. Mon code : {code}",
  de: "Hallo Dewey! Ich habe ein Buch von {name}. Mein Code: {code}",
  hi: "\u0928\u092E\u0938\u094D\u0924\u0947 \u0921\u094D\u092F\u0942\u0908! \u092E\u0947\u0930\u0947 \u092A\u093E\u0938 {name} \u0915\u0940 \u0915\u093F\u0924\u093E\u092C \u0939\u0948\u0964 \u092E\u0947\u0930\u093E \u0915\u094B\u0921: {code}",
  pt: "Oi Dewey! Estou com um livro de {name}. Meu c\xF3digo \xE9 {code}",
  zh: "\u4F60\u597D Dewey\uFF01\u6211\u501F\u4E86{name}\u7684\u4E66\u3002\u6211\u7684\u4EE3\u7801\uFF1A{code}"
};
const plain = (s) => String(s || "").replace(/[\u{10000}-\u{10FFFF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
const claimText = (code, locale, name) => (CLAIM[locale] || CLAIM.en).replace("{name}", () => plain(name)).replace("{code}", code);
function claimLang(text) {
  const t = String(text || "").normalize("NFC");
  if (!readLoanCode(t)) return void 0;
  const lang = Object.keys(CLAIM).find((l) => t.includes(CLAIM[l].split("{name}")[0].trim().normalize("NFC")));
  return lang === "en" ? null : lang;
}
const SEND = {
  en: `I lent you "{title}" on Shelf. Tap this and press send to confirm you have it. We'll be friends on Shelf and see each other's books. No app needed:`,
  he: '\u05D4\u05E9\u05D0\u05DC\u05EA\u05D9 \u05DC\u05DA \u05D0\u05EA "{title}" \u05D1-Shelf. \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D0\u05E9\u05E8 \u05E9\u05D4\u05E1\u05E4\u05E8 \u05D0\u05E6\u05DC\u05DA. \u05E0\u05D4\u05D9\u05D4 \u05D7\u05D1\u05E8\u05D9\u05DD \u05D1-Shelf \u05D5\u05E0\u05E8\u05D0\u05D4 \u05D0\u05D7\u05D3 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05E0\u05D9. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4:',
  ar: '\u0623\u0639\u0631\u062A\u0643 "{title}" \u0639\u0644\u0649 Shelf. \u0627\u0636\u063A\u0637 \u0647\u0646\u0627 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u062A\u0623\u0643\u064A\u062F \u0623\u0646 \u0627\u0644\u0643\u062A\u0627\u0628 \u0645\u0639\u0643. \u0633\u0646\u0635\u0628\u062D \u0623\u0635\u062F\u0642\u0627\u0621 \u0639\u0644\u0649 Shelf \u0648\u064A\u0631\u0649 \u0643\u0644 \u0645\u0646\u0627 \u0643\u062A\u0628 \u0627\u0644\u0622\u062E\u0631. \u0628\u0644\u0627 \u062A\u0637\u0628\u064A\u0642:',
  es: 'Te prest\xE9 "{title}" en Shelf. Toca aqu\xED y pulsa enviar para confirmar que lo tienes. Seremos amigos en Shelf y veremos los libros del otro. Sin instalar nada:',
  fr: "Je t'ai pr\xEAt\xE9 \xAB {title} \xBB sur Shelf. Touche ce lien et appuie sur envoyer pour confirmer que tu l'as. Nous serons amis sur Shelf et chacun verra les livres de l'autre. Sans application :",
  de: "Ich habe dir \u201E{title}\u201C auf Shelf geliehen. Tipp hier und sende die Nachricht, um zu best\xE4tigen, dass du es hast. Dann sind wir auf Shelf befreundet und sehen die B\xFCcher voneinander. Ganz ohne App:",
  hi: '\u092E\u0948\u0902\u0928\u0947 \u0906\u092A\u0915\u094B Shelf \u092A\u0930 "{title}" \u0909\u0927\u093E\u0930 \u0926\u0940 \u0939\u0948\u0964 \u0915\u093F\u0924\u093E\u092C \u0906\u092A\u0915\u0947 \u092A\u093E\u0938 \u0939\u0948, \u092F\u0939 \u092C\u0924\u093E\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0915\u0947 \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902\u0964 \u0939\u092E Shelf \u092A\u0930 \u0926\u094B\u0938\u094D\u0924 \u092C\u0928 \u091C\u093E\u090F\u0901\u0917\u0947 \u0914\u0930 \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0947\u0902\u0917\u0947\u0964 \u0915\u093F\u0938\u0940 \u0910\u092A \u0915\u0940 \u091C\u093C\u0930\u0942\u0930\u0924 \u0928\u0939\u0940\u0902:',
  pt: 'Emprestei "{title}" para voc\xEA no Shelf. Toque aqui e envie a mensagem para confirmar que est\xE1 com o livro. Seremos amigos no Shelf e veremos os livros um do outro. Sem precisar de app:',
  zh: "\u6211\u5728 Shelf \u4E0A\u628A\u300A{title}\u300B\u501F\u7ED9\u4F60\u4E86\u3002\u70B9\u8FD9\u91CC\uFF0C\u518D\u70B9\u53D1\u9001\uFF0C\u786E\u8BA4\u4E66\u5728\u4F60\u90A3\u91CC\u3002\u6211\u4EEC\u4F1A\u6210\u4E3A Shelf \u597D\u53CB\uFF0C\u80FD\u770B\u5230\u5F7C\u6B64\u7684\u4E66\u3002\u4E0D\u9700\u8981\u4E0B\u8F7D\u5E94\u7528\uFF1A"
};
const newLoanCode = () => `LOAN-${newCode()}`;
const newGuestEmail = () => `guest-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}@phone.shelf.is`;
const loanInvite = (loan, locale = "en") => ({
  message: `\u{1F4DA} ${(SEND[locale] || SEND.en).replace("{title}", () => loan.book_title)}
${joinLink(loan.claim_code)}`,
  phone: loan.guest_phone || null
});
const withCode = async (entities, loan) => loan.claim_code ? loan : entities.GuestLoan.update(loan.id, { claim_code: newLoanCode() });
const accountOf = async (entities, email) => (await entities.User.filter({ email: { $in: [.../* @__PURE__ */ new Set([email || "", normEmail(email)])] } }, null, 1))[0] || null;
const withLender = async (entities, loan) => publicName(loan.owner_name, "") ? loan : { ...loan, owner_name: publicName((await accountOf(entities, loan.owner_email))?.full_name, "") };
async function findLoan(entities, code) {
  const [loan] = await entities.GuestLoan.filter({ claim_code: code }, null, 1);
  return loan ? withLender(entities, loan) : null;
}
const claimUrl = (loan, locale) => `https://wa.me/${deweyNumber()}?text=${encodeURIComponent(claimText(loan.claim_code, locale, publicName(loan.owner_name, "a friend").split(" ")[0]))}`;
async function loanPage(entities, rawCode) {
  const code = readLoanCode(rawCode);
  const loan = code && await findLoan(entities, code);
  if (!loan) return null;
  const lender = await accountOf(entities, loan.owner_email);
  const locale = lender?.agent_state?.lang || userLang(lender);
  return { locale, lender: publicName(loan.owner_name, "").split(" ")[0], chatUrl: claimUrl(loan, locale) };
}
async function closeGuestLoans(entities, book_id) {
  const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  for (const g of await entities.GuestLoan.filter({ book_id, status: { $in: ["invited", "handed_over"] } })) {
    await entities.GuestLoan.update(g.id, { status: "returned", returned_at: today, ...g.guest_phone && { guest_phone: null } });
  }
}
async function connect(entities, user, loan) {
  const { Connection } = entities;
  const mine = (await connectionsOf(entities, user.email)).find((c) => same(c.email, loan.owner_email));
  const asked = (await connectionsOf(entities, loan.guest_email)).find((c) => c.status === "pending" && same(c.email, loan.owner_email));
  if (mine && mine.status !== "pending") {
    if (asked) await Connection.delete(asked.id);
    return mine.status === "accepted" ? { friends: true } : {};
  }
  const accepted = { status: "accepted", recipient_email: user.email, recipient_name: user.full_name || loan.guest_name || "" };
  let row;
  if (mine) {
    row = await Connection.update(mine.id, { status: "accepted" });
    if (asked) await Connection.delete(asked.id);
  } else if (asked) row = await Connection.update(asked.id, accepted);
  else row = await Connection.create({ requester_email: loan.owner_email, requester_name: loan.owner_name || "", ...accepted });
  return { friends: true, id: row.id };
}
async function claimLoan(entities, user, code, phones) {
  const loan = await findLoan(entities, code);
  if (!loan) return { kind: "invalid" };
  const about = { name: publicName(loan.owner_name, "your friend"), title: loan.book_title, due: loan.due_date || "" };
  if (same(loan.owner_email, user.email)) return { kind: "self", ...about };
  if (loan.claimed_at && !same(loan.guest_email, user.email)) return { kind: "used" };
  if (!loan.guest_phone && !same(loan.guest_email, user.email) && (await entities.User.filter({ email: normEmail(loan.guest_email) }, null, 1)).length) return { kind: "used" };
  if (loan.guest_phone && !phones.includes(loan.guest_phone)) return { kind: "other_number", name: about.name };
  const [book] = await entities.Book.filter({ id: loan.book_id });
  const theirsNow = [loan.guest_email, user.email].some((e) => same(book?.borrower_email, e));
  if (book?.status !== "checked_out" || loan.status === "returned" || !theirsNow) return { kind: "back", ...about };
  about.due = book.due_date || "";
  if (loan.claimed_at) return { kind: "loan", already: true, ...about };
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const name = publicName(loan.guest_name, "") || publicName(user.full_name, "");
  const theirs = { borrower_email: user.email, borrower_name: name };
  await entities.Book.update(book.id, theirs);
  for (const h of await entities.LendingHistory.filter({ book_id: book.id, status: "out" })) {
    if (same(h.borrower_email, loan.guest_email)) await entities.LendingHistory.update(h.id, theirs);
  }
  const lender = await accountOf(entities, loan.owner_email);
  const friends = lender && await letInByFriend(entities, user, lender) ? await connect(entities, user, loan) : {};
  await entities.GuestLoan.update(loan.id, {
    guest_email: user.email,
    guest_name: name,
    guest_phone: null,
    claimed_at: now,
    recipient_confirmed_at: loan.recipient_confirmed_at || now,
    status: "handed_over",
    handed_over_at: loan.handed_over_at || now
  });
  const who = name || "Someone";
  await entities.Notification.create({
    recipient_email: loan.owner_email,
    type: "loan_receipt_confirmed",
    title: "Receipt confirmed",
    message: `${who} confirmed they received "${loan.book_title}".`,
    book_id: loan.book_id,
    book_title: loan.book_title,
    read: false
  }).catch((e) => console.error("loan claimed notification", e.message));
  if (friends.id) {
    await sendAlert({ asServiceRole: { entities } }, lender.email, "invite_joined", [who], { key: `invite_joined:${lender.id}:${user.id}` });
  }
  return { kind: "loan", already: false, ...about, connected: !!friends.id, undo: friends.id ? { kind: "friend", id: friends.id, name: about.name } : null };
}
export {
  claimLang,
  claimLoan,
  claimText,
  claimUrl,
  closeGuestLoans,
  findLoan,
  fullNumber,
  loanInvite,
  loanPage,
  newGuestEmail,
  newLoanCode,
  readLoanCode,
  typedNumber,
  withCode,
  withLender
};
