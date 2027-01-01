// Lending a book to someone by their phone number (Shimon, December 2026).
//
// Shelf never writes to the number. The lender sends a message from their own WhatsApp with a link,
// shelf.is/join/LOAN-XXXXXXXX, which opens a chat with Dewey with claimText typed in. Pressing
// send proves the number is theirs, so the loan moves to their account, new or old, and the two
// become friends. Until then the book is lent to a placeholder address that gets no mail.
//
// A book lent by email has the same link, for someone whose account is a WhatsApp number: their
// address and their number would otherwise stay two people.
//
// On guest_loans.extra: claim_code, guest_phone (deleted once claimed or returned), claimed_at.
//
// `entities` is a service-role entity client.
import { letInByFriend } from "./inviteOnly.ts";
import { connectionsOf, joinLink, newCode } from "./invites.ts";
import { userLang } from "./emailLanguage.ts";
import { normEmail, publicName } from "./groups.ts";
import { countryOf } from "./nudges.ts";
import { deweyEnabled, deweyNumber } from "./whatsapp.ts";
import { sendAlert } from "./whatsappAlerts.ts";

const same = (a, b) => !!a && normEmail(a) === normEmail(b);

export function readLoanCode(text) {
  const m = String(text || "").toUpperCase().match(/(?:^|[^A-Z0-9])LOAN-([A-HJKMNP-Z2-9]{8})(?![A-Z0-9])/);
  return m ? `LOAN-${m[1]}` : null;
}

// Countries where the 0 people put before a number is part of it, or that have none.
const KEEPS_ZERO = new Set(["39"]);

// The number as WhatsApp needs it: +972541234567. `own` is the lender's number, because people
// leave out the country code of their own country. null: not a number, or no way to tell.
export function fullNumber(raw, own = "") {
  const typed = String(raw || "").trim();
  if (!/^[+\d\s().\-\u200e\u200f\u2010-\u2015\u202a-\u202e\u2066-\u2069]+$/.test(typed)) return null;
  const digits = typed.replace(/\D/g, "");
  const fits = (d) => (/^[1-9]\d{7,14}$/.test(d) ? `+${d}` : null);
  if (/^\W*\+/.test(typed)) return fits(digits.replace(/^9720/, "972")); // "+972 (0)54…"
  if (digits.startsWith("00")) return fits(digits.slice(2));
  const country = countryOf(own);
  if (/^05\d{8}$/.test(digits) && (!country || country === "1")) return fits(`972${digits.slice(1)}`); // in Israel with a foreign number
  if (digits.length > 10) return digits.startsWith("0") ? (country ? fits(country + digits.slice(1)) : null) : fits(digits);
  if (!country || digits.length < 7) return null;
  if (country === "1") return /^[2-9]\d{9}$/.test(digits) ? `+1${digits}` : null;
  return fits(country + (KEEPS_ZERO.has(country) ? digits : digits.replace(/^0/, "")));
}

// A friend's number as someone typed it on the website -> { phone } or { error }. Never says
// whether the number is on Shelf.
export async function typedNumber(entities, user, raw) {
  if (!deweyEnabled()) return { error: "WhatsApp is not available for this account." };
  const mine = (await entities.WhatsappLink.filter({ user_id: user.id })).map((l) => l.phone);
  const phone = fullNumber(raw, mine[0] || user.phone_number);
  if (!phone) return { error: "That number doesn't look right. Start it with + and the country code." };
  if (mine.includes(phone)) return { error: "That's your own number." };
  return { phone };
}

// What the borrower sends Dewey. The part after {name} says which language the link is in.
const CLAIM = {
  en: "Hi Dewey! I have a book from {name}. My code is {code}",
  he: "היי דיואי! יש אצלי ספר בהשאלה מאת {name}. הקוד שלי: {code}",
  ar: "مرحبا ديوي! لدي كتاب من {name}. رمزي: {code}",
  es: "¡Hola, Dewey! Tengo un libro de {name}. Mi código es {code}",
  fr: "Bonjour Dewey ! J'ai un livre de {name}. Mon code : {code}",
  de: "Hallo Dewey! Ich habe ein Buch von {name}. Mein Code: {code}",
  hi: "नमस्ते ड्यूई! मेरे पास {name} की किताब है। मेरा कोड: {code}",
  pt: "Oi Dewey! Estou com um livro de {name}. Meu código é {code}",
  zh: "你好 Dewey！我借了{name}的书。我的代码：{code}",
};
const plain = (s) => String(s || "").replace(/[\u{10000}-\u{10FFFF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
export const claimText = (code, locale, name) =>
  (CLAIM[locale] || CLAIM.en).replace("{name}", () => plain(name)).replace("{code}", code);

// Its language, whatever the name in it is written in; null for English, which can also mean that
// the lender's language is all we know. undefined: not such a text.
export function claimLang(text) {
  const t = String(text || "").normalize("NFC");
  if (!readLoanCode(t)) return undefined;
  const lang = Object.keys(CLAIM).find((l) => t.includes(CLAIM[l].split("{name}")[0].trim().normalize("NFC")));
  return lang === "en" ? null : lang;
}

// What the lender sends, in their own language.
const SEND = {
  en: "I lent you \"{title}\" on Shelf. Tap this and press send to confirm you have it. We'll be friends on Shelf and see each other's books. No app needed:",
  he: "השאלתי לך את \"{title}\" ב-Shelf. לוחצים כאן ושולחים את ההודעה כדי לאשר שהספר אצלך. נהיה חברים ב-Shelf ונראה אחד את הספרים של השני. בלי אפליקציה:",
  ar: "أعرتك \"{title}\" على Shelf. اضغط هنا وأرسل الرسالة لتأكيد أن الكتاب معك. سنصبح أصدقاء على Shelf ويرى كل منا كتب الآخر. بلا تطبيق:",
  es: "Te presté \"{title}\" en Shelf. Toca aquí y pulsa enviar para confirmar que lo tienes. Seremos amigos en Shelf y veremos los libros del otro. Sin instalar nada:",
  fr: "Je t'ai prêté « {title} » sur Shelf. Touche ce lien et appuie sur envoyer pour confirmer que tu l'as. Nous serons amis sur Shelf et chacun verra les livres de l'autre. Sans application :",
  de: "Ich habe dir „{title}“ auf Shelf geliehen. Tipp hier und sende die Nachricht, um zu bestätigen, dass du es hast. Dann sind wir auf Shelf befreundet und sehen die Bücher voneinander. Ganz ohne App:",
  hi: "मैंने आपको Shelf पर \"{title}\" उधार दी है। किताब आपके पास है, यह बताने के लिए यहाँ टैप करके संदेश भेजें। हम Shelf पर दोस्त बन जाएँगे और एक-दूसरे की किताबें देख सकेंगे। किसी ऐप की ज़रूरत नहीं:",
  pt: "Emprestei \"{title}\" para você no Shelf. Toque aqui e envie a mensagem para confirmar que está com o livro. Seremos amigos no Shelf e veremos os livros um do outro. Sem precisar de app:",
  zh: "我在 Shelf 上把《{title}》借给你了。点这里，再点发送，确认书在你那里。我们会成为 Shelf 好友，能看到彼此的书。不需要下载应用：",
};

export const newLoanCode = () => `LOAN-${newCode()}`;
export const newGuestEmail = () => `guest-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}@phone.shelf.is`;

// -> { message, phone } for the lender to send
export const loanInvite = (loan, locale = "en") => ({
  message: `📚 ${(SEND[locale] || SEND.en).replace("{title}", () => loan.book_title)}\n${joinLink(loan.claim_code)}`,
  phone: loan.guest_phone || null,
});

// Loans from before this, and those by email, get their code when it's first needed.
export const withCode = async (entities, loan) =>
  (loan.claim_code ? loan : entities.GuestLoan.update(loan.id, { claim_code: newLoanCode() }));

// Most books and loans don't say who their owner is, so the name comes from the account.
const accountOf = async (entities, email) =>
  (await entities.User.filter({ email: { $in: [...new Set([email || "", normEmail(email)])] } }, null, 1))[0] || null;
export const withLender = async (entities, loan) =>
  (publicName(loan.owner_name, "") ? loan : { ...loan, owner_name: publicName((await accountOf(entities, loan.owner_email))?.full_name, "") });

export async function findLoan(entities, code) {
  const [loan] = await entities.GuestLoan.filter({ claim_code: code }, null, 1);
  return loan ? withLender(entities, loan) : null;
}

// The chat with Dewey the link opens.
export const claimUrl = (loan, locale) => `https://wa.me/${deweyNumber()}?text=${encodeURIComponent(claimText(loan.claim_code, locale, publicName(loan.owner_name, "a friend").split(" ")[0]))}`;

// Behind shelf.is/join/LOAN-…: who lent the book, never which one.
export async function loanPage(entities, rawCode) {
  const code = readLoanCode(rawCode);
  const loan = code && await findLoan(entities, code);
  if (!loan) return null;
  const lender = await accountOf(entities, loan.owner_email);
  const locale = lender?.agent_state?.lang || userLang(lender);
  return { locale, lender: publicName(loan.owner_name, "").split(" ")[0], chatUrl: claimUrl(loan, locale) };
}

// The loan is over: its number isn't needed anymore.
export async function closeGuestLoans(entities, book_id) {
  const today = new Date().toISOString().split("T")[0];
  for (const g of await entities.GuestLoan.filter({ book_id, status: { $in: ["invited", "handed_over"] } })) {
    await entities.GuestLoan.update(g.id, { status: "returned", returned_at: today, ...(g.guest_phone && { guest_phone: null }) });
  }
}

async function connect(entities, user, loan) {
  const { Connection } = entities;
  const mine = (await connectionsOf(entities, user.email)).find((c) => same(c.email, loan.owner_email));
  // Lending by email asked that address to be friends. This is the same person.
  const asked = (await connectionsOf(entities, loan.guest_email)).find((c) => c.status === "pending" && same(c.email, loan.owner_email));
  if (mine && mine.status !== "pending") {
    if (asked) await Connection.delete(asked.id);
    return mine.status === "accepted" ? { friends: true } : {}; // a no stays a no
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

// Someone sent Dewey the text of such a link.
// phones: the numbers proven to be theirs (whatsapp_links)
// -> { kind: "invalid" | "self" | "used" | "other_number" | "back", name, title }
//  | { kind: "loan", already, name, title, due, connected, undo }
export async function claimLoan(entities, user, code, phones) {
  const loan = await findLoan(entities, code);
  if (!loan) return { kind: "invalid" };
  const about = { name: publicName(loan.owner_name, "your friend"), title: loan.book_title, due: loan.due_date || "" };
  if (same(loan.owner_email, user.email)) return { kind: "self", ...about };
  // Checked before anything about the loan is said: a forwarded link tells nobody else about it.
  if (loan.claimed_at && !same(loan.guest_email, user.email)) return { kind: "used" };
  // They made an account with the address it was lent to, so it's theirs already.
  if (!loan.guest_phone && !same(loan.guest_email, user.email) && (await entities.User.filter({ email: normEmail(loan.guest_email) }, null, 1)).length) return { kind: "used" };
  if (loan.guest_phone && !phones.includes(loan.guest_phone)) return { kind: "other_number", name: about.name };

  const [book] = await entities.Book.filter({ id: loan.book_id });
  // Already moved to them when an earlier try failed halfway.
  const theirsNow = [loan.guest_email, user.email].some((e) => same(book?.borrower_email, e));
  if (book?.status !== "checked_out" || loan.status === "returned" || !theirsNow) return { kind: "back", ...about };
  about.due = book.due_date || ""; // it may have been extended
  if (loan.claimed_at) return { kind: "loan", already: true, ...about };

  const now = new Date().toISOString();
  const name = publicName(loan.guest_name, "") || publicName(user.full_name, "");
  const theirs = { borrower_email: user.email, borrower_name: name };
  await entities.Book.update(book.id, theirs);
  for (const h of await entities.LendingHistory.filter({ book_id: book.id, status: "out" })) {
    if (same(h.borrower_email, loan.guest_email)) await entities.LendingHistory.update(h.id, theirs);
  }
  const lender = await accountOf(entities, loan.owner_email);
  const friends = lender && await letInByFriend(entities, user, lender) ? await connect(entities, user, loan) : {};
  // Last, so a failure before this can be tried again.
  await entities.GuestLoan.update(loan.id, {
    guest_email: user.email, guest_name: name, guest_phone: null, claimed_at: now,
    recipient_confirmed_at: loan.recipient_confirmed_at || now, status: "handed_over", handed_over_at: loan.handed_over_at || now,
  });

  const who = name || "Someone";
  await entities.Notification.create({
    recipient_email: loan.owner_email, type: "loan_receipt_confirmed", title: "Receipt confirmed",
    message: `${who} confirmed they received "${loan.book_title}".`,
    book_id: loan.book_id, book_title: loan.book_title, read: false,
  }).catch((e) => console.error("loan claimed notification", e.message));
  if (friends.id) {
    await sendAlert({ asServiceRole: { entities } }, lender.email, "invite_joined", [who], { key: `invite_joined:${lender.id}:${user.id}` });
  }
  return { kind: "loan", already: false, ...about, connected: !!friends.id, undo: friends.id ? { kind: "friend", id: friends.id, name: about.name } : null };
}
