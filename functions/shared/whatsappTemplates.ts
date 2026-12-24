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
