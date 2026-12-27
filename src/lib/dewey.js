// Dewey, Shelf's librarian on WhatsApp (server/agent/). A first message from a new
// WhatsApp number creates the account, so this link is a full way to sign up.
// Running your own copy? Put your own number here and regenerate DeweyQr.jsx.
export const DEWEY_PHONE = "+1 216 500 9420";
export const DEWEY_URL = "https://wa.me/12165009420?text=Hi%20Dewey";

// Opens the chat with a greeting typed in, in the visitor's language: Dewey answers in
// the language people write to him in. DeweyQr.jsx holds the same links as QR codes.
const GREETINGS = {
  he: "היי דיואי", ar: "مرحبا ديوي", es: "Hola Dewey", fr: "Bonjour Dewey", de: "Hallo Dewey", hi: "नमस्ते ड्यूई", pt: "Oi Dewey", zh: "你好 Dewey",
};
// Dewey offers people who already have an account the website after one of these (offerWebsite in
// server/agent/conversation.js).
export const SITE_GREETINGS = ["Hi Dewey", ...Object.values(GREETINGS)];
export const deweyChatUrl = (lang) =>
  GREETINGS[lang] ? `${DEWEY_URL.split("?")[0]}?text=${encodeURIComponent(GREETINGS[lang])}` : DEWEY_URL;

// What the page of books (/s/:id) types into the chat. Dewey reads these
// (server/agent/words.js, find.js), so change them together.
const ASK = {
  en: ["Can I borrow {title}?", " by "],
  he: ["אפשר לשאול את {title}?", " מאת "],
  ar: ["هل يمكنني استعارة {title}؟", " تأليف "],
  es: ["¿Puedo pedir prestado {title}?", " por "],
  fr: ["Puis-je emprunter {title} ?", " par "],
  de: ["Kann ich {title} ausleihen?", ", von "],
  hi: ["मुझे {title} चाहिए", " लेखक "],
  pt: ["Posso pegar emprestado {title}?", " por "],
  zh: ["我想借{title}", "，作者"],
};
export function askToBorrow({ title, author }, lang) {
  const [ask, by] = ASK[lang] || ASK.en;
  const book = title.split(":")[0].trim() + (author ? by + author : "");
  return ask.replace("{title}", () => book);
}

const LIST_BOOKS = { he: "ספרים", ar: "كتب", es: "libros", fr: "livres", de: "Bücher", hi: "किताबें", pt: "livros", zh: "书" };
export const listBooks = (lang) => LIST_BOOKS[lang] || "books";
