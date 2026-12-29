// Dewey, Shelf's librarian on WhatsApp (server/agent/). A first message from a new
// WhatsApp number creates the account, so this link is a full way to sign up.
// Running your own copy? Put your own number here and regenerate DeweyQr.jsx.
export const DEWEY_PHONE = "+1 216 500 9420";
export const DEWEY_URL = "https://wa.me/12165009420?text=Hi%20Dewey";

// The chat with nothing typed in, for sending a photo.
export const DEWEY_CHAT = DEWEY_URL.split("?")[0];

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

// What the page of a book sticker types into the chat (src/pages/StickerPage.jsx). Dewey goes by the
// code after the # (server/agent/street.js).
const FOUND = {
  en: ["Hi Dewey! I found {title} at a street bookcase", "Hi Dewey! I found a book at a street bookcase"],
  he: ["היי דיואי! מצאתי את {title} בספריית רחוב", "היי דיואי! מצאתי ספר בספריית רחוב"],
  ar: ["مرحبا ديوي! وجدت {title} في مكتبة شارع", "مرحبا ديوي! وجدت كتابا في مكتبة شارع"],
  es: ["¡Hola Dewey! Encontré {title} en una estantería callejera", "¡Hola Dewey! Encontré un libro en una estantería callejera"],
  fr: ["Bonjour Dewey ! J'ai trouvé {title} dans une boîte à livres", "Bonjour Dewey ! J'ai trouvé un livre dans une boîte à livres"],
  de: ["Hallo Dewey! Ich habe {title} in einem Bücherschrank gefunden", "Hallo Dewey! Ich habe ein Buch in einem Bücherschrank gefunden"],
  hi: ["नमस्ते ड्यूई! मुझे {title} सड़क की किताब अलमारी में मिली", "नमस्ते ड्यूई! मुझे सड़क की किताब अलमारी में एक किताब मिली"],
  pt: ["Oi Dewey! Encontrei {title} em uma estante de rua", "Oi Dewey! Encontrei um livro em uma estante de rua"],
  zh: ["你好 Dewey！我在街头书架找到了{title}", "你好 Dewey！我在街头书架找到了一本书"],
};
export function foundBook(code, title, lang) {
  const [named, unnamed] = FOUND[lang] || FOUND.en;
  const short = String(title || "").split(":")[0].trim().slice(0, 80);
  return `${short ? named.replace("{title}", () => short) : unnamed} #${code}`;
}
export const deweyStickerUrl = (code, title, lang) => `${DEWEY_URL.split("?")[0]}?text=${encodeURIComponent(foundBook(code, title, lang))}`;
