// The WhatsApp messages Dewey may send first. Outside 24 hours of someone's last
// message, WhatsApp only delivers templates Meta has approved, so each one below is
// created in Twilio and submitted to Meta by POST /api/agent/templates.
//
// Approved wording can't be edited: to change a message, raise its version, deploy,
// and submit again. Meta's rules: a message can't start or end with a {{variable}}
// (a full stop after it doesn't count as text), and has to stay
// about the person's own loan (no promotion) to count as "utility".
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
  // More time with a book (handleExtensionRequest, extendLoan).
  extension_request: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "Sunday, January 10", "request"],
    buttons: [["extend:approve:{{4}}", { en: "Approve", he: "לאשר" }], ["extend:reject:{{4}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} asked to keep your book \"{{2}}\" until {{3}}. Would you like to approve?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} להחזיק בספר שלכם \"{{2}}\" עד {{3}}. לאשר?",
  },
  extension_approved: {
    version: 2,
    samples: ["Noa Levi", "Piranesi", "Sunday, January 10"],
    en: "Hi, it's Dewey from Shelf. {{1}} gave you more time with \"{{2}}\". Please return it by {{3}} at the latest.",
    he: "היי, כאן דיואי מ-Shelf. קיבלתם עוד זמן מ-{{1}} עם הספר \"{{2}}\". נא להחזיר אותו עד {{3}} לכל המאוחר.",
  },
  extension_declined: {
    version: 2,
    samples: ["Noa Levi", "Piranesi", "Sunday, January 10"],
    en: "Hi, it's Dewey from Shelf. {{1}} can't give you more time with \"{{2}}\". It's still due back on {{3}}, as agreed.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלכם לעוד זמן עם \"{{2}}\" לא אושרה על ידי {{1}}. מועד ההחזרה נשאר {{3}}, כפי שסוכם.",
  },
  // A book someone asked Dewey to look out for (sendWishAlerts).
  wish_found: {
    version: 1,
    samples: ["Piranesi", "Noa Levi", "wish"],
    buttons: [["wish:ask:{{3}}", { en: "Ask to borrow", he: "לבקש לשאול" }]],
    en: "Hi, it's Dewey from Shelf. You asked me to look out for \"{{1}}\", and {{2}} has it to lend. Want me to ask to borrow it?",
    he: "היי, כאן דיואי מ-Shelf. ביקשתם שאחפש בשבילכם את \"{{1}}\", והספר נמצא אצל {{2}} ופנוי להשאלה. לבקש אותו בשבילכם?",
  },
  book_back: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/book/123"],
    en: "Hi, it's Dewey from Shelf. You asked me to tell you when \"{{1}}\" is available to borrow again, and now it is. You can request it at {{2}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. ביקשתם שאודיע לכם כשאפשר יהיה שוב לשאול את \"{{1}}\", ועכשיו אפשר. אפשר לבקש את הספר בכתובת {{2}} באתר.",
  },
  // Someone asked to be friends (functions/shared/friends.ts).
  friend_request: {
    version: 1,
    samples: ["Noa Levi", "request"],
    buttons: [["friend:accept:{{2}}", { en: "Accept", he: "לאשר" }], ["friend:decline:{{2}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} wants to be your friend on Shelf. If you accept, you'll see each other's books. Would you like to accept?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשת חברות מ-{{1}}. אם תאשרו, תוכלו לראות זה את הספרים של זה. לאשר?",
  },
  // The reading reminder someone asked for (sendReadingNudges).
  reading_nudge: {
    version: 1,
    samples: ["Piranesi"],
    buttons: [["reading:stop", { en: "Stop reminders", he: "להפסיק תזכורות" }]],
    en: "Hi, it's Dewey from Shelf with the reading reminder you asked for. Read \"{{1}}\" for 5 minutes, then tell me what page you get to.",
    he: "היי, כאן דיואי מ-Shelf עם תזכורת הקריאה שביקשתם. קראו את \"{{1}}\" במשך 5 דקות, ואז כתבו לי לאיזה עמוד הגעתם.",
  },
  // The weekly summary someone said yes to (sendReadingWeek).
  reading_week: {
    version: 1,
    samples: ["43", "3", "2"],
    buttons: [["week:stop", { en: "Stop weekly summary", he: "להפסיק סיכום שבועי" }]],
    en: "Hi, it's Dewey from Shelf with the weekly reading summary you asked for. Pages read in the last 7 days: {{1}}. Days with reading: {{2}}. Books: {{3}}. To add to it, text me the page you're on.",
    he: "היי, כאן דיואי מ-Shelf עם סיכום הקריאה השבועי שביקשתם. עמודים שקראתם ב-7 הימים האחרונים: {{1}}. ימים עם קריאה: {{2}}. ספרים: {{3}}. כדי להוסיף, כתבו לי באיזה עמוד אתם.",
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
    version: 2,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:approve:{{3}}", { en: "Approve", he: "לאשר" }],
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "לבקש פיקדון" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "לדחות" }],
    ],
    // Kept as plain as borrow_request: Meta filed version 1, which explained deposits, as marketing.
    en: "Hi, it's Dewey from Shelf. {{1}} asked to borrow your book \"{{2}}\". You aren't friends on Shelf. Would you like to approve, ask for a deposit, or decline?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} לשאול מכם את הספר \"{{2}}\". אתם לא חברים ב-Shelf. לאשר, לבקש פיקדון או לדחות?",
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
    buttons: [["lend:handover:{{3}}", { en: "I handed it over", he: "מסרתי את הספר", ar: "سلّمت الكتاب", es: "Ya lo entregué", fr: "Je l'ai remis", de: "Buch übergeben", hi: "किताब दे दी", pt: "Já entreguei", zh: "书已交给对方" }]],
    en: "✓ I told {{1}} it's a yes. Once you've given them \"{{2}}\", tap below and I'll mark it as lent.",
    he: "✓ הודעתי ל-{{1}} שאישרתם. אחרי שהספר \"{{2}}\" יימסר, לחצו כאן ואסמן אותו כמושאל.",
    ar: "✓ أخبرت {{1}} أنك وافقت. بعد تسليم \"{{2}}\"، اضغط أدناه وسأسجّله كمُعار.",
    es: "✓ Le dije a {{1}} que sí. Cuando le entregues \"{{2}}\", toca abajo y lo marcaré como prestado.",
    fr: "✓ J'ai dit oui à {{1}}. Une fois « {{2}} » remis, touchez ci-dessous et je le marquerai comme prêté.",
    de: "✓ Ich habe {{1}} gesagt, dass du einverstanden bist. Sobald du „{{2}}“ übergeben hast, tipp unten, und ich markiere es als verliehen.",
    hi: "✓ मैंने {{1}} को हाँ कह दी। \"{{2}}\" देने के बाद नीचे टैप करें और मैं इसे उधार दी हुई दर्ज कर दूँगा।",
    pt: "✓ Eu disse a {{1}} que sim. Depois de entregar \"{{2}}\", toque abaixo e eu marco como emprestado.",
    zh: "✓ 我已告诉 {{1}} 你同意了。把《{{2}}》交给对方后，点下面的按钮，我会标记为已借出。",
  },
  // Dewey's first message: what Shelf is, and two choices (server/agent/conversation.js).
  welcome: {
    version: 2,
    sessionOnly: true,
    samples: [],
    buttons: [["dewey:find", { en: "Find a book", he: "למצוא ספר", ar: "البحث عن كتاب", es: "Buscar un libro", fr: "Chercher un livre", de: "Buch suchen", hi: "किताब खोजें", pt: "Buscar um livro", zh: "找一本书" }], ["dewey:lend", { en: "Lend my books", he: "להשאיל ספרים", ar: "إعارة كتبي", es: "Prestar mis libros", fr: "Prêter mes livres", de: "Bücher verleihen", hi: "किताबें उधार दें", pt: "Emprestar livros", zh: "借出我的书" }]],
    en: "Hi, I'm Dewey 🤓, Shelf's librarian. I remember your page in every book, and help friends and groups borrow each other's books. What book are you reading? Send me a photo of it and tell me what page you're on.",
    he: "היי, אני דיואי 🤓, הספרן של Shelf. אני זוכר באיזה עמוד אתם בכל ספר, ועוזר לחברים ולקבוצות לשאול ספרים זה מזה. איזה ספר אתם קוראים? שלחו לי תמונה שלו וכתבו לי באיזה עמוד אתם.",
    ar: "مرحبًا، أنا ديوي 🤓، أمين مكتبة Shelf. أتذكر صفحتك في كل كتاب، وأساعد الأصدقاء والمجموعات على استعارة الكتب بعضهم من بعض. ما الكتاب الذي تقرؤه؟ أرسل لي صورة له وأخبرني في أي صفحة أنت.",
    es: "Hola, soy Dewey 🤓, el bibliotecario de Shelf. Recuerdo en qué página vas de cada libro y ayudo a amigos y grupos a prestarse libros. ¿Qué libro estás leyendo? Mándame una foto y dime en qué página vas.",
    fr: "Bonjour, je suis Dewey 🤓, le bibliothécaire de Shelf. Je retiens votre page dans chaque livre et j'aide amis et groupes à se prêter leurs livres. Quel livre lisez-vous ? Envoyez-m'en une photo et dites-moi à quelle page vous êtes.",
    de: "Hallo, ich bin Dewey 🤓, der Bibliothekar von Shelf. Ich merke mir deine Seite in jedem Buch und helfe Freunden und Gruppen, sich gegenseitig Bücher zu leihen. Welches Buch liest du gerade? Schick mir ein Foto davon und sag mir, auf welcher Seite du bist.",
    hi: "नमस्ते, मैं ड्यूई 🤓 हूँ, Shelf का लाइब्रेरियन। मैं याद रखता हूँ कि आप हर किताब में किस पेज पर हैं, और दोस्तों व समूहों को एक-दूसरे की किताबें उधार लेने में मदद करता हूँ। आप कौन सी किताब पढ़ रहे हैं? मुझे उसकी फ़ोटो भेजिए और बताइए कि आप किस पेज पर हैं।",
    pt: "Oi, eu sou o Dewey 🤓, o bibliotecário do Shelf. Eu lembro em que página você está em cada livro e ajudo amigos e grupos a emprestar livros uns aos outros. Que livro você está lendo? Me mande uma foto dele e diga em que página está.",
    zh: "你好，我是 Dewey 🤓，Shelf 的图书管理员。我会记住你每本书读到第几页，也帮朋友和群组互相借书。你在读什么书？拍张照片发给我，再告诉我读到第几页。",
  },
};

// The welcome with what people are told once (fullNotice in server/agent/alerts.js), so a
// first hello gets one message. Raise NOTICE_VERSION when the notice changes.
const NOTICE_VERSION = 1;
const NOTICE = {
  en: "I'll message you here about borrow requests and due dates. Text STOP to turn that off.\n\nI keep our chats, with no time limit, so the Shelf team can improve me. They're deleted if you ask us or delete your account. More: {page}",
  he: "אכתוב לכם כאן כשמבקשים מכם ספר וכשצריך להחזיר. כדי להפסיק, כתבו \"עצור\".\n\nאני שומר את השיחות שלנו ללא הגבלת זמן, כדי שצוות Shelf יוכל לשפר אותי. הן יימחקו אם תבקשו מאיתנו או תמחקו את החשבון. עוד על זה: {page}",
  ar: "سأراسلك هنا بشأن طلبات الاستعارة ومواعيد الإرجاع. اكتب \"توقف\" لإيقاف ذلك.\n\nأحتفظ بمحادثاتنا دون حد زمني كي يتمكن فريق Shelf من تحسيني. تُحذف إذا طلبت منا ذلك أو حذفت حسابك. المزيد: {page}",
  es: "Te escribiré por aquí sobre solicitudes de préstamo y fechas de devolución. Escribe STOP para desactivarlo.\n\nGuardo nuestras conversaciones sin límite de tiempo para que el equipo de Shelf pueda mejorarme. Se borran si nos lo pides o eliminas tu cuenta. Más información: {page}",
  fr: "Je vous écrirai ici pour les demandes d'emprunt et les dates de retour. Écrivez STOP pour désactiver ces messages.\n\nJe garde nos conversations sans limite de durée pour que l'équipe de Shelf puisse m'améliorer. Elles sont supprimées si vous nous le demandez ou supprimez votre compte. En savoir plus : {page}",
  de: "Ich schreibe dir hier, wenn es um Leihanfragen und Rückgabetermine geht. Schreib STOP, um das auszuschalten.\n\nIch speichere unsere Chats ohne zeitliche Begrenzung, damit das Shelf-Team mich verbessern kann. Sie werden gelöscht, wenn du uns darum bittest oder dein Konto löschst. Mehr dazu: {page}",
  hi: "उधार के अनुरोधों और लौटाने की तारीख़ों के बारे में मैं आपको यहाँ लिखूँगा। इसे बंद करने के लिए STOP लिखें।\n\nमैं हमारी बातचीत बिना किसी समय-सीमा के रखता हूँ, ताकि Shelf की टीम मुझे बेहतर बना सके। अगर आप हमसे कहते हैं या अपना खाता मिटाते हैं, तो इसे मिटा दिया जाता है। और जानें: {page}",
  pt: "Vou escrever aqui sobre pedidos de empréstimo e datas de devolução. Escreva STOP para desativar.\n\nGuardo nossas conversas sem limite de tempo para que a equipe do Shelf possa me melhorar. Elas são apagadas se você nos pedir ou excluir sua conta. Saiba mais: {page}",
  zh: "有人向你借书或书该还时，我会在这里告诉你。发 STOP 就能关闭。\n\n我会无限期保存我们的聊天，以便 Shelf 团队改进我。如果你向我们提出要求或删除账号，这些聊天会被删除。了解更多：{page}",
};
TEMPLATES.welcome_notice = {
  ...TEMPLATES.welcome,
  version: `${TEMPLATES.welcome.version}_${NOTICE_VERSION}`,
  ...Object.fromEntries(Object.entries(NOTICE).map(([lang, text]) => [lang, `${TEMPLATES.welcome[lang]}\n\n${text}`])),
};

// The languages every template is written in, submitted to Meta one by one. The two
// session-only templates need no approval, so they're in all of Shelf's languages.
export const LANGS = ["en", "he"];
const META_LANG = { pt: "pt_BR", zh: "zh_CN" };
export const templateName = (kind, lang) => `shelf_${kind}_${lang}_v${TEMPLATES[kind].version}`;

// The Twilio Content API body for one template.
export function templateContent(kind, lang) {
  const d = TEMPLATES[kind];
  const page = (Deno.env.get("APP_URL") || "https://shelf.is").replace(/^https?:\/\//, "") + "/privacy";
  const body = d[lang].replace("{page}", page);
  return {
    friendly_name: templateName(kind, lang),
    language: META_LANG[lang] || lang,
    variables: Object.fromEntries(d.samples.map((s, i) => [String(i + 1), s])),
    types: d.buttons
      ? { "twilio/quick-reply": { body, actions: d.buttons.map(([id, title]) => ({ type: "QUICK_REPLY", title: title[lang], id })) } }
      : { "twilio/text": { body } },
  };
}
