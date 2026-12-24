// The WhatsApp messages Dewey may send first. Outside 24 hours of someone's last
// message, WhatsApp only delivers templates Meta has approved, so each one below is
// created in Twilio and submitted to Meta by POST /api/agent/templates.
//
// Approved wording can't be edited: to change a message, raise its version, deploy,
// and submit again. Meta's rules: a message can't start or end with a {{variable}},
// and has to stay about the person's own loan (no promotion) to count as "utility".
//
//   samples: example values Meta's reviewers see
//   buttons: [id, label]; the id comes back when it's tapped (server/agent/alerts.js)
//   sessionOnly: only sent right after a message from the person, so needs no approval

export const TEMPLATES = {
  borrow_request: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "לאשר" }], ["lend:reject:{{3}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} asked to borrow your book \"{{2}}\". Would you like to lend it?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} לשאול מכם את הספר \"{{2}}\". לאשר את ההשאלה?",
  },
  request_approved: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} approved your request to borrow \"{{2}}\". Please arrange a time with them to pick it up.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלכם לשאול את \"{{2}}\" אושרה על ידי {{1}}. אפשר לתאם ביניכם מתי לאסוף את הספר.",
  },
  request_declined: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} can't lend you \"{{2}}\" right now, so your borrow request is closed.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלכם לשאול את \"{{2}}\" נדחתה על ידי {{1}}, ולכן היא נסגרה.",
  },
  request_declined_note: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "I'm still reading it, ask me next month"],
    en: "Hi, it's Dewey from Shelf. {{1}} can't lend you \"{{2}}\" right now, so your borrow request is closed. Their note: \"{{3}}\".",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלכם לשאול את \"{{2}}\" נדחתה על ידי {{1}}, ולכן היא נסגרה. ההערה שצורפה: \"{{3}}\".",
  },
  due_soon: {
    version: 1,
    samples: ["Piranesi", "Noa Levi", "Sunday, January 10"],
    en: "Hi, it's Dewey from Shelf. A reminder that \"{{1}}\", which you borrowed from {{2}}, is due back on {{3}}. If you need more time, please ask them.",
    he: "היי, כאן דיואי מ-Shelf. תזכורת: הספר \"{{1}}\" ששאלתם מ-{{2}} צריך לחזור עד {{3}}. אם צריך עוד זמן, אפשר לבקש ישירות.",
  },
  due_today: {
    version: 1,
    samples: ["Piranesi", "Noa Levi"],
    en: "Hi, it's Dewey from Shelf. \"{{1}}\", which you borrowed from {{2}}, is due back today. If you need more time, please ask them.",
    he: "היי, כאן דיואי מ-Shelf. הספר \"{{1}}\" ששאלתם מ-{{2}} צריך לחזור היום. אם צריך עוד זמן, אפשר לבקש ישירות.",
  },
  overdue: {
    version: 1,
    samples: ["Piranesi", "Noa Levi", "Sunday, January 10"],
    en: "Hi, it's Dewey from Shelf. \"{{1}}\", which you borrowed from {{2}}, was due back on {{3}}. Please return it when you can, or ask them for more time.",
    he: "היי, כאן דיואי מ-Shelf. הספר \"{{1}}\" ששאלתם מ-{{2}} היה אמור לחזור עד {{3}}. נא להחזיר אותו כשאפשר, או לבקש עוד זמן.",
  },
  book_back: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/book/123"],
    en: "Hi, it's Dewey from Shelf. You asked me to tell you when \"{{1}}\" is available to borrow again, and now it is. You can request it at {{2}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. ביקשתם שאודיע לכם כשאפשר יהיה שוב לשאול את \"{{1}}\", ועכשיו אפשר. אפשר לבקש את הספר בכתובת {{2}} באתר.",
  },
  // A friend or group invite was used (server/agent/invite.js).
  invite_joined: {
    version: 1,
    samples: ["Noa Levi"],
    en: "Hi, it's Dewey from Shelf. {{1}} joined through your invite link and can now see your books. To undo it, reply \"remove\" and their name.",
    he: "היי, כאן דיואי מ-Shelf. הצטרפות חדשה דרך קישור ההזמנה שלכם: {{1}}. מעכשיו הספרים שלכם גלויים שם. כדי לבטל, אפשר להשיב \"להסיר\" ואת השם.",
  },
  // Deposits (functions/shared/deposits.ts): only between people who aren't friends.
  borrow_request_deposit: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:approve:{{3}}", { en: "Approve", he: "לאשר" }],
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "לבקש פיקדון" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "לדחות" }],
    ],
    en: "Hi, it's Dewey from Shelf. {{1}} asked to borrow your book \"{{2}}\". You aren't friends on Shelf yet, so you can ask for a deposit: they save a card, and it's charged only if the book never comes back. Would you like to lend it?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} לשאול ממך את הספר \"{{2}}\". אתם עדיין לא חברים ב-Shelf, אז אפשר לבקש פיקדון: שומרים כרטיס, והוא מחויב רק אם הספר לא חוזר. לאשר את ההשאלה?",
  },
  deposit_card_needed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20", "deposit"],
    buttons: [["deposit:card:{{4}}", { en: "Save a card", he: "לשמור כרטיס" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} approved your request to borrow \"{{2}}\" and asked for a {{3}} deposit. Save a card to go ahead. Nothing is charged unless the book never comes back.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלך אושרה על ידי {{1}}: אפשר לשאול את \"{{2}}\" עם פיקדון של {{3}}. כדי להמשיך צריך לשמור כרטיס. לא יהיה חיוב, אלא אם הספר לא יחזור.",
  },
  deposit_card_saved: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:handover:{{3}}", { en: "I handed it over", he: "מסרתי את הספר" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} saved a card for the deposit on \"{{2}}\", so you can hand the book over. Tap below once you have.",
    he: "היי, כאן דיואי מ-Shelf. נשמר כרטיס לפיקדון על ידי {{1}}, ואפשר למסור את הספר \"{{2}}\". אחרי המסירה, לחצו כאן.",
  },
  deposit_return_reported: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "deposit"],
    buttons: [["deposit:back:{{3}}", { en: "I have it back", he: "הספר חזר אליי" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} says your book \"{{2}}\" is back with you. Tap below to confirm, and I'll release the deposit.",
    he: "היי, כאן דיואי מ-Shelf. קיבלנו עדכון מ-{{1}} שהספר \"{{2}}\" חזר אליך. לחצו כאן לאישור, והפיקדון ישוחרר.",
  },
  deposit_claimed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20", "Sunday, January 10", "deposit"],
    buttons: [["deposit:returned:{{5}}", { en: "I returned it", he: "החזרתי אותו" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} says \"{{2}}\" never came back. Your card will be charged {{3}} on {{4}} unless you return the book. If you already returned it, tap below and a person will look into it.",
    he: "היי, כאן דיואי מ-Shelf. לפי {{1}}, הספר \"{{2}}\" לא חזר. הכרטיס שלך יחויב ב-{{3}} בתאריך {{4}}, אלא אם הספר יוחזר. אם כבר החזרת אותו, לחצו כאן ואדם מהצוות יבדוק.",
  },
  deposit_charged_borrower: {
    version: 1,
    samples: ["Piranesi", "$20"],
    en: "Hi, it's Dewey from Shelf. \"{{1}}\" wasn't returned, so your card was charged {{2}} for a new copy. If that's a mistake, write to hello@shelf.is.",
    he: "היי, כאן דיואי מ-Shelf. הספר \"{{1}}\" לא הוחזר, ולכן הכרטיס שלך חויב ב-{{2}} עבור עותק חדש. אם זו טעות, כתבו אל hello@shelf.is.",
  },
  deposit_charged_lender: {
    version: 1,
    samples: ["Piranesi"],
    en: "Hi, it's Dewey from Shelf. The deposit for \"{{1}}\" was charged, and we'll order you a new copy. We'll write to you to arrange delivery.",
    he: "היי, כאן דיואי מ-Shelf. הפיקדון על \"{{1}}\" חויב, ונזמין עבורך עותק חדש. נכתוב לך כדי לתאם את המשלוח.",
  },
  handover: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:handover:{{3}}", { en: "I handed it over", he: "מסרתי את הספר" }]],
    en: "✓ I told {{1}} it's a yes. Once you've given them \"{{2}}\", tap below and I'll mark it as lent.",
    he: "✓ הודעתי ל-{{1}} שאישרתם. אחרי שהספר \"{{2}}\" יימסר, לחצו כאן ואסמן אותו כמושאל.",
  },
  // Dewey's first message: what Shelf is, and two choices (server/agent/conversation.js).
  welcome: {
    version: 1,
    sessionOnly: true,
    samples: [],
    buttons: [["dewey:find", { en: "Find a book", he: "למצוא ספר" }], ["dewey:lend", { en: "Lend my books", he: "להשאיל ספרים" }]],
    en: "Hi, I'm Dewey 🤓, Shelf's librarian. Shelf lets friends and groups borrow each other's books. Tell me what you want to read and I'll see who has it, or lend your own and I'll keep track of who has them. What would you like to do?",
    he: "היי, אני דיואי 🤓, הספרן של Shelf. ב-Shelf חברים וקבוצות שואלים ספרים זה מזה. ספרו לי מה בא לכם לקרוא ואבדוק למי יש, או השאילו ספרים משלכם ואעקוב אחרי מי מחזיק בהם. מה תרצו לעשות?",
  },
};

export const LANGS = ["en", "he"];
export const templateName = (kind, lang) => `shelf_${kind}_${lang}_v${TEMPLATES[kind].version}`;

// The Twilio Content API body for one template.
export function templateContent(kind, lang) {
  const d = TEMPLATES[kind];
  const body = d[lang];
  return {
    friendly_name: templateName(kind, lang),
    language: lang,
    variables: Object.fromEntries(d.samples.map((s, i) => [String(i + 1), s])),
    types: d.buttons
      ? { "twilio/quick-reply": { body, actions: d.buttons.map(([id, title]) => ({ type: "QUICK_REPLY", title: title[lang], id })) } }
      : { "twilio/text": { body } },
  };
}
