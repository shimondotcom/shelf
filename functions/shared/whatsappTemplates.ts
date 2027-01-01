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
//   long: variables that may be longer than the usual 200 characters
//   sessionOnly: only sent right after a message from the person, so needs no approval

export const TEMPLATES = {
  borrow_request: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "לאשר" }], ["lend:reject:{{3}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} asked to borrow your book \"{{2}}\". Would you like to lend it?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} לשאול מכם את הספר \"{{2}}\". לאשר את ההשאלה?",
  },
  // Requests not answered after a few days (sendRequestReminders): one, with buttons, or several.
  request_reminder: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "לאשר" }], ["lend:reject:{{3}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} is still waiting for your answer about borrowing your book \"{{2}}\". Would you like to approve or decline?",
    he: "היי, כאן דיואי מ-Shelf. הבקשה של {{1}} לשאול מכם את הספר \"{{2}}\" עדיין ממתינה לתשובה. לאשר או לדחות?",
  },
  requests_reminder: {
    version: 1,
    samples: ["\"Piranesi\" (Noa Levi), \"Dune\" (Sam Cohen) and 1 more", "https://shelf.is/dashboard?tab=lending"],
    en: "Hi, it's Dewey from Shelf. Requests to borrow your books are still waiting for your answer: {{1}}. You can approve or decline them at {{2}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. בקשות לשאול ספרים שלכם עדיין ממתינות לתשובה: {{1}}. אפשר לאשר או לדחות אותן בכתובת {{2}} באתר.",
  },
  // The day before an unanswered request ends, and then the borrower hears it did (unansweredNotices.ts).
  request_last_call: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "לאשר" }], ["lend:reject:{{3}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} asked to borrow your book \"{{2}}\" and is still waiting for your answer. If I don't hear from you by tomorrow, the request will be cancelled. Would you like to approve or decline?",
    he: "היי, כאן דיואי מ-Shelf. הבקשה של {{1}} לשאול מכם את הספר \"{{2}}\" עדיין ממתינה לתשובה. אם לא אשמע מכם עד מחר, הבקשה תבוטל. לאשר או לדחות?",
  },
  requests_last_call: {
    version: 1,
    samples: ["\"Piranesi\" (Noa Levi), \"Dune\" (Sam Cohen) and 1 more", "https://shelf.is/dashboard?tab=lending"],
    en: "Hi, it's Dewey from Shelf. Requests to borrow your books are still waiting for your answer: {{1}}. If I don't hear from you by tomorrow, they will be cancelled. You can approve or decline them at {{2}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. בקשות לשאול ספרים שלכם עדיין ממתינות לתשובה: {{1}}. אם לא אשמע מכם עד מחר, הן יבוטלו. אפשר לאשר או לדחות אותן בכתובת {{2}} באתר.",
  },
  request_unanswered: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. I didn't get an answer from {{1}} about your request to borrow \"{{2}}\", so the request was cancelled. If you still need the book, you can request it again.",
    he: "היי, כאן דיואי מ-Shelf. לא קיבלתי תשובה מ-{{1}} לגבי הבקשה שלכם לשאול את \"{{2}}\", ולכן הבקשה בוטלה. אם אתם עדיין צריכים את הספר, אפשר לבקש שוב.",
  },
  requests_unanswered: {
    version: 1,
    samples: ["\"Piranesi\" (Noa Levi), \"Dune\" (Sam Cohen) and 1 more"],
    en: "Hi, it's Dewey from Shelf. I didn't get an answer about these requests to borrow books: {{1}}. They were cancelled. If you still need the books, you can request them again.",
    he: "היי, כאן דיואי מ-Shelf. לא קיבלתי תשובה לגבי הבקשות שלכם לשאול ספרים: {{1}}. הבקשות בוטלו. אם אתם עדיין צריכים את הספרים, אפשר לבקש שוב.",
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
  // The borrower took their request back (cancelBorrowRequest); the second when the lender had
  // already said where the book is waiting.
  request_cancelled: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} no longer needs your book \"{{2}}\", so their borrow request is closed.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה מ-{{1}} לשאול מכם את הספר \"{{2}}\" בוטלה, והספר נשאר אצלכם.",
  },
  pickup_cancelled: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} no longer needs your book \"{{2}}\", so their borrow request is closed. If you already left it out for them, you can take it back.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה מ-{{1}} לשאול מכם את הספר \"{{2}}\" בוטלה. אם כבר השארתם אותו לאיסוף, אפשר לקחת אותו בחזרה.",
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
  // The same, left at a street bookcase (streetWishes.ts).
  street_wish: {
    version: 1,
    samples: ["Piranesi", "Meir Garden, Tel Aviv", "https://shelf.is/bookcases/n123"],
    en: "Hi, it's Dewey from Shelf. You asked me to look out for \"{{1}}\", and someone just left a copy at a street bookcase: {{2}}. You can see where that is at {{3}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. ביקשתם שאחפש בשבילכם את \"{{1}}\", ומישהו השאיר עכשיו עותק בספריית רחוב: {{2}}. אפשר לראות איפה זה בכתובת {{3}} באתר.",
  },
  // Someone who scanned the sticker in a book they were holding (functions/shared/homeStickers.ts).
  lent_in_hand: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} said yes, so \"{{2}}\" is marked as lent to you. When you bring it back, you can scan the sticker again.",
    he: "היי, כאן דיואי מ-Shelf. ההשאלה אושרה על ידי {{1}}, והספר \"{{2}}\" רשום עכשיו אצלכם. כשתחזירו אותו, אפשר לסרוק שוב את המדבקה.",
  },
  // Someone scanned the sticker in a book that isn't theirs.
  book_on_shelf: {
    version: 1,
    samples: ["Piranesi", "find"],
    buttons: [["found:free:{{2}}", { en: "Yes, it's free", he: "כן, הוא חופשי" }], ["found:keep:{{2}}", { en: "No, I want it back", he: "לא, אני רוצה אותו" }]],
    en: "Hi, it's Dewey from Shelf. Someone scanned the sticker in your book \"{{1}}\" and says it was on a public bookshelf. Did you give it away?",
    he: "היי, כאן דיואי מ-Shelf. מישהו סרק את המדבקה בספר שלכם \"{{1}}\" וכתב שהוא היה בספריית רחוב. מסרתם אותו?",
  },
  book_found: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/b/2345678"],
    en: "Hi, it's Dewey from Shelf. Someone found your book \"{{1}}\" and left you a message. You can read it at {{2}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. מישהו מצא את הספר שלכם \"{{1}}\" והשאיר לכם הודעה. אפשר לקרוא אותה בכתובת {{2}} באתר.",
  },
  book_back: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/book/123"],
    en: "Hi, it's Dewey from Shelf. You asked me to tell you when \"{{1}}\" is available to borrow again, and now it is. You can request it at {{2}} on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. ביקשתם שאודיע לכם כשאפשר יהיה שוב לשאול את \"{{1}}\", ועכשיו אפשר. אפשר לבקש את הספר בכתובת {{2}} באתר.",
  },
  // Someone asked to be friends (functions/shared/friends.ts).
  friend_request: {
    // Plain on purpose: Meta filed version 1 ("wants to be your friend") as marketing.
    version: 2,
    samples: ["Noa Levi", "request"],
    buttons: [["friend:accept:{{2}}", { en: "Accept", he: "לאשר" }], ["friend:decline:{{2}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. You have a friend request from {{1}} waiting for your answer. Friends can see each other's books. Would you like to accept or decline?",
    he: "היי, כאן דיואי מ-Shelf. בקשת חברות מ-{{1}} ממתינה לתשובה שלכם. חברים יכולים לראות זה את הספרים של זה. לאשר או לדחות?",
  },
  // A group's admin invited a friend who is on Shelf (tellInvited in functions/shared/groups.ts).
  group_invite: {
    version: 1,
    samples: ["Noa Levi", "Tuesday Book Club", "invitation"],
    buttons: [["group:accept:{{3}}", { en: "Accept", he: "לאשר" }], ["group:decline:{{3}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. You have an invitation from {{1}} to the group \"{{2}}\", waiting for your answer. People in a group can see each other's books. Would you like to accept or decline?",
    he: "היי, כאן דיואי מ-Shelf. הזמנה מ-{{1}} לקבוצה \"{{2}}\" ממתינה לתשובה שלכם. חברי הקבוצה יכולים לראות זה את הספרים של זה. לאשר או לדחות?",
  },
  // Someone wants to share one shelf with them (sharing.ts). It says what a yes shows to whom.
  shelf_invite: {
    version: 1,
    samples: ["Dana Levi", "invitation"],
    buttons: [["shelf:accept:{{2}}", { en: "Share a shelf", he: "מדף משותף" }], ["shelf:decline:{{2}}", { en: "No, thanks", he: "לא, תודה" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} would like the two of you to share one shelf. You'd both see all your books, and either of you could add, lend and remove them. Friends and groups of either of you would see the books of both, with your names and area. You can stop at any time and keep the books you added. Would you like to?",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} שיהיה לשניכם מדף אחד משותף. שניכם תראו את כל הספרים, וכל אחד מכם יוכל להוסיף, להשאיל ולהסיר אותם. החברים והקבוצות של כל אחד מכם יראו את הספרים של שניכם, עם השמות והאזור שלכם. אפשר להפסיק בכל רגע, וכל אחד שומר את הספרים שהוסיף. מתאים לכם?",
  },
  shelf_joined: {
    version: 1,
    samples: ["Dana Levi"],
    en: "Hi, it's Dewey from Shelf. {{1}} said yes, so the two of you share one shelf now. Whatever either of you adds is on it.",
    he: "היי, כאן דיואי מ-Shelf. התקבלה תשובה חיובית מ-{{1}}, ומעכשיו יש לשניכם מדף אחד משותף. כל ספר שאחד מכם מוסיף נמצא עליו.",
  },
  shelf_ended: {
    version: 1,
    samples: ["Dana Levi"],
    en: "Hi, it's Dewey from Shelf. You and {{1}} no longer share one shelf. The books you added are still on yours.",
    he: "היי, כאן דיואי מ-Shelf. המדף שלכם ושל {{1}} כבר לא משותף. הספרים שהוספתם נשארו על המדף שלכם.",
  },
  // A friend who runs a group added them to it (tellAdded in functions/shared/groups.ts).
  group_added: {
    version: 1,
    samples: ["Noa Levi", "Tuesday Book Club", "membership"],
    buttons: [["group:leave:{{3}}", { en: "Leave the group", he: "לצאת מהקבוצה" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} added you to the group \"{{2}}\". People in a group can see each other's books. If you don't want to be in it, tap below to leave.",
    he: "היי, כאן דיואי מ-Shelf. צורפתם לקבוצה \"{{2}}\" על ידי {{1}}. חברי הקבוצה יכולים לראות זה את הספרים של זה. אם אתם לא רוצים להיות בה, לחצו כאן כדי לצאת.",
  },
  // The same for someone who wrote in the last 24 hours. {{4}} is how many books there are and,
  // for people with none of their own, a request for 5 (server/agent/groupBooks.js).
  group_added_books: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Tuesday Book Club", "membership", "There are 42 books you can borrow."],
    buttons: [["group:leave:{{3}}", { en: "Leave the group", he: "לצאת מהקבוצה", ar: "مغادرة المجموعة", es: "Salir del grupo", fr: "Quitter le groupe", de: "Gruppe verlassen", hi: "समूह छोड़ें", pt: "Sair do grupo", zh: "退出群组" }]],
    en: "{{1}} added you to the group \"{{2}}\", so you can see each other's books.\n\n{{4}}\n\nDon't want to be in it? Tap below to leave.",
    he: "צורפתם לקבוצה \"{{2}}\" על ידי {{1}}, ועכשיו כולם שם רואים זה את הספרים של זה.\n\n{{4}}\n\nלא רוצים להיות בה? לחצו כאן כדי לצאת.",
    ar: "أضافك {{1}} إلى المجموعة \"{{2}}\"، ويمكن لأعضائها رؤية كتب بعضهم.\n\n{{4}}\n\nلا تريد البقاء فيها؟ اضغط أدناه للمغادرة.",
    es: "{{1}} te agregó al grupo \"{{2}}\", donde todos ven los libros de los demás.\n\n{{4}}\n\n¿No quieres estar? Toca abajo para salir.",
    fr: "{{1}} vous a ajouté au groupe « {{2}} », où chacun voit les livres des autres.\n\n{{4}}\n\nVous ne voulez pas en faire partie ? Touchez ci-dessous pour le quitter.",
    de: "{{1}} hat dich zur Gruppe „{{2}}“ hinzugefügt. Dort sehen alle die Bücher der anderen.\n\n{{4}}\n\nDu möchtest nicht dabei sein? Tipp unten, um sie zu verlassen.",
    hi: "{{1}} ने आपको समूह \"{{2}}\" में जोड़ा है, जहाँ सब एक-दूसरे की किताबें देख सकते हैं।\n\n{{4}}\n\nइसमें नहीं रहना चाहते? छोड़ने के लिए नीचे टैप करें।",
    pt: "{{1}} adicionou você ao grupo \"{{2}}\", onde todos veem os livros uns dos outros.\n\n{{4}}\n\nNão quer participar? Toque abaixo para sair.",
    zh: "{{1}} 把你加入了群组“{{2}}”，成员可以看到彼此的书。\n\n{{4}}\n\n不想加入？点下面的按钮退出。",
  },
  // Someone asks to join their group, for its admins (findGroups.ts). {{3}} is what they wrote.
  group_request: {
    version: 1,
    samples: ["Noa Levi", "Tuesday Book Club", "I live in Baka and know Sam from the group", "request"],
    long: [3],
    buttons: [["group:yes:{{4}}", { en: "Accept", he: "לאשר" }], ["group:no:{{4}}", { en: "Decline", he: "לדחות" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} is asking to join your group \"{{2}}\". They wrote: \"{{3}}\". People in a group see each other's names and books. Would you like to accept or decline?",
    he: "היי, כאן דיואי מ-Shelf. בקשה חדשה להצטרף לקבוצה שלכם \"{{2}}\", מ-{{1}}. ההודעה שצורפה: \"{{3}}\". חברי קבוצה רואים את השמות והספרים אחד של השני. לאשר או לדחות?",
  },
  // Told to a group's admins (sendGroupJoins). {{1}} is one name or several.
  group_joined: {
    version: 1,
    samples: ["Noa Levi and Sam Cohen", "Tuesday Book Club"],
    en: "Hi, it's Dewey from Shelf. {{1}} joined your group \"{{2}}\". You can see all its members on the group's page on Shelf.",
    he: "היי, כאן דיואי מ-Shelf. הצטרפות חדשה לקבוצה שלכם \"{{2}}\": {{1}}. אפשר לראות את כל החברים בדף הקבוצה באתר.",
  },
  // A new group opened because enough friends joined, for its members (groupOpened.ts).
  group_opened: {
    version: 1,
    samples: ["Tuesday Book Club"],
    en: "Hi, it's Dewey from Shelf. Your group \"{{1}}\" is open now, because enough friends have joined. Its members can borrow each other's books from today. Text me \"books\" to see what there is.",
    he: "היי, כאן דיואי מ-Shelf. הקבוצה שלכם \"{{1}}\" נפתחה, כי הצטרפו אליה מספיק חברים. מהיום אפשר לשאול בה ספרים אחד מהשני. כתבו לי \"ספרים\" כדי לראות מה יש.",
  },
  // What's new on Shelf, for its admins only (sendAdminUpdates).
  admin_update: {
    version: 1,
    samples: ["Noa Levi joined Shelf, added 3 books; Sam Cohen asked to borrow \"Dune\""],
    long: [1],
    buttons: [["updates:stop", { en: "Stop updates", he: "להפסיק עדכונים" }]],
    en: "Hi, it's Dewey from Shelf with the admin update you asked for. New activity: {{1}}. The numbers are on your admin page.",
    he: "היי, כאן דיואי מ-Shelf עם עדכון המנהלים שביקשתם. פעילות חדשה: {{1}}. המספרים מחכים בדף הניהול.",
  },
  // Something Dewey can't do yet, for Shelf's admins only (sendIdeaAsks).
  idea_ask: {
    version: 1,
    samples: ["Audiobooks", "a1b2c3"],
    buttons: [["idea:yes:{{2}}", { en: "Yes, build it", he: "כן, לבנות" }], ["idea:no:{{2}}", { en: "Not now", he: "לא עכשיו" }]],
    en: "Hi, it's Dewey from Shelf. Someone would like something I can't do yet: \"{{1}}\". Should we build it?",
    he: "היי, כאן דיואי מ-Shelf. ביקשו ממני משהו שאני עוד לא יודע לעשות: \"{{1}}\". לבנות את זה?",
  },
  // Something about a street bookcase that needs a person, for Shelf's admins only (sendBookcaseAsks).
  bookcase_ask: {
    version: 1,
    samples: ["Someone says the bookcase at Rothschild 12, Tel Aviv is gone: \"The city took it away\". Remove it from the map?", "a1b2c3"],
    long: [1],
    buttons: [["bookcase:yes:{{2}}", { en: "Yes", he: "כן" }], ["bookcase:no:{{2}}", { en: "No", he: "לא" }]],
    en: "Hi, it's Dewey from Shelf. A street bookcase needs your decision. {{1}} The details are on your admin page, under Bookcases.",
    he: "היי, כאן דיואי מ-Shelf. צריך החלטה שלכם על ספריית רחוב. {{1}} הפרטים בדף הניהול, תחת ספריות רחוב.",
  },
  // The reading reminder someone asked for (sendReadingNudges).
  reading_nudge: {
    version: 1,
    samples: ["Piranesi"],
    buttons: [["reading:stop", { en: "Stop reminders", he: "להפסיק תזכורות" }]],
    en: "Hi, it's Dewey from Shelf with the reading reminder you asked for. Read \"{{1}}\" for 5 minutes, then tell me what page you get to.",
    he: "היי, כאן דיואי מ-Shelf עם תזכורת הקריאה שביקשתם. קראו את \"{{1}}\" במשך 5 דקות, ואז כתבו לי לאיזה עמוד הגעתם.",
  },
  // The daily check-in someone said yes to (sendReadingNudges), with a book and without.
  reading_checkin: {
    version: 1,
    samples: ["Piranesi"],
    buttons: [["reading:later", { en: "Not today", he: "לא היום" }], ["reading:stop", { en: "Turn this off", he: "לכבות" }]],
    en: "Did you read \"{{1}}\" today? If so, tell me what page you're on and I'll keep track of it for you. You can always turn this off.",
    he: "קראתם היום את \"{{1}}\"? אם כן, כתבו לי באיזה עמוד אתם ואני אעקוב בשבילכם. תמיד אפשר לכבות את השאלה הזאת.",
  },
  reading_checkin_new: {
    version: 1,
    samples: [],
    buttons: [["reading:later", { en: "Not today", he: "לא היום" }], ["reading:stop", { en: "Turn this off", he: "לכבות" }]],
    en: "Did you read today? If so, tell me the name of the book and what page you're on, and I'll keep track of it for you. You can always turn this off.",
    he: "קראתם היום? אם כן, כתבו לי את שם הספר ובאיזה עמוד אתם, ואני אעקוב בשבילכם. תמיד אפשר לכבות את השאלה הזאת.",
  },
  // The weekly summary someone said yes to (sendReadingWeek).
  reading_week: {
    version: 1,
    samples: ["43", "3", "2"],
    buttons: [["week:stop", { en: "Stop weekly summary", he: "להפסיק סיכום שבועי" }]],
    en: "Hi, it's Dewey from Shelf with the weekly reading summary you asked for. Pages read in the last 7 days: {{1}}. Days with reading: {{2}}. Books: {{3}}. To add to it, text me the page you're on.",
    he: "היי, כאן דיואי מ-Shelf עם סיכום הקריאה השבועי שביקשתם. עמודים שקראתם ב-7 הימים האחרונים: {{1}}. ימים עם קריאה: {{2}}. ספרים: {{3}}. כדי להוסיף, כתבו לי באיזה עמוד אתם.",
  },
  // New books from friends and groups, once a week (sendWeeklyDigest), and the same together
  // with the reading summary for those who get that (sendReadingWeek).
  new_books: {
    version: 1,
    samples: ["\"Piranesi\" (Noa Levi), \"Dune\" (Sam Cohen) and 4 more"],
    buttons: [["books:stop", { en: "Stop weekly list", he: "להפסיק רשימה שבועית" }]],
    en: "Hi, it's Dewey from Shelf with your weekly list of new books you can borrow from friends and groups: {{1}}. To see them, text me \"books\".",
    he: "היי, כאן דיואי מ-Shelf עם הרשימה השבועית של ספרים חדשים שאפשר לשאול מחברים ומקבוצות: {{1}}. כדי לראות אותם, כתבו לי \"ספרים\".",
  },
  reading_week_books: {
    version: 1,
    samples: ["43", "3", "2", "\"Piranesi\" (Noa Levi), \"Dune\" (Sam Cohen) and 4 more"],
    buttons: [["week:stop", { en: "Stop weekly summary", he: "להפסיק סיכום שבועי" }], ["books:stop", { en: "Stop weekly list", he: "להפסיק רשימה שבועית" }]],
    en: "Hi, it's Dewey from Shelf with the weekly reading summary you asked for. Pages read in the last 7 days: {{1}}. Days with reading: {{2}}. Books: {{3}}. New books you can borrow from friends and groups: {{4}}. To see them, text me \"books\".",
    he: "היי, כאן דיואי מ-Shelf עם סיכום הקריאה השבועי שביקשתם. עמודים שקראתם ב-7 הימים האחרונים: {{1}}. ימים עם קריאה: {{2}}. ספרים: {{3}}. ספרים חדשים שאפשר לשאול מחברים ומקבוצות: {{4}}. כדי לראות אותם, כתבו לי \"ספרים\".",
  },
  // A friend or group invite was used (server/agent/invite.js).
  invite_joined: {
    version: 1,
    samples: ["Noa Levi"],
    en: "Hi, it's Dewey from Shelf. {{1}} joined through your invite link and can now see your books. To undo it, reply \"remove\" and their name.",
    he: "היי, כאן דיואי מ-Shelf. הצטרפות חדשה דרך קישור ההזמנה שלכם: {{1}}. מעכשיו הספרים שלכם גלויים שם. כדי לבטל, אפשר להשיב \"להסיר\" ואת השם.",
  },
  invite_far: {
    version: 1,
    samples: ["Noa Levi"],
    en: "Hi, it's Dewey from Shelf. {{1}} joined through your invite link. They're too far away to swap books, so you're not connected.",
    he: "היי, כאן דיואי מ-Shelf. הצטרפות חדשה דרך קישור ההזמנה שלכם: {{1}}. המרחק ביניכם גדול מדי להחלפת ספרים, אז לא חיברתי ביניכם.",
  },
  // Deposits (functions/shared/deposits.ts): only from people who aren't friends, or whom the lender doesn't know.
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
  // Their saved card is used (savedCards.ts), so it needs no button.
  deposit_card_used: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20"],
    en: "Hi, it's Dewey from Shelf. {{1}} approved your request to borrow \"{{2}}\" with a {{3}} deposit, on the card you saved. Nothing is charged unless the book never comes back.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלך אושרה על ידי {{1}}: אפשר לשאול את \"{{2}}\" עם פיקדון של {{3}}, על הכרטיס ששמרת. לא יהיה חיוב, אלא אם הספר לא יחזור.",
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
  deposit_damage_claimed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20", "Sunday, January 10", "deposit"],
    buttons: [["deposit:see:{{5}}", { en: "See and answer", he: "לצפייה ולתשובה" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} says \"{{2}}\" came back badly damaged and asks you to pay {{3}} for another copy. Your card is charged only if you agree. Tap below to see the photo. You can answer until {{4}}, and saying no is fine too.",
    he: "היי, כאן דיואי מ-Shelf. לפי {{1}}, הספר \"{{2}}\" חזר עם נזק רציני, והתבקשתם לשלם {{3}} עבור עותק אחר. הכרטיס יחויב רק אם תסכימו. לחצו כאן כדי לראות את התמונה. אפשר לענות עד {{4}}, וגם לא היא תשובה.",
  },
  deposit_damage_charged: {
    version: 1,
    samples: ["Piranesi", "$20"],
    en: "Hi, it's Dewey from Shelf. You agreed to pay for another copy of \"{{1}}\", and your card was charged {{2}}. Thank you!",
    he: "היי, כאן דיואי מ-Shelf. הסכמתם לשלם עבור עותק אחר של \"{{1}}\", והכרטיס שלך חויב ב-{{2}}. תודה!",
  },
  deposit_damage_settle: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} didn't agree to pay for another copy of \"{{2}}\", so nothing was charged. Anything more is between the two of you.",
    he: "היי, כאן דיואי מ-Shelf. לא התקבלה הסכמה מ-{{1}} לשלם עבור עותק אחר של \"{{2}}\", ולכן לא היה חיוב. מכאן זה ביניכם.",
  },
  // The video, for people who joined before it was in the hello (sendVideoLink).
  how_it_works: {
    version: 1,
    samples: [],
    en: "Hi, it's Dewey from Shelf. When you joined, I forgot to show you how Shelf works. Watch our 1-minute video: https://shelf.is/watch/en",
    he: "היי, כאן דיואי מ-Shelf. כשהצטרפתם שכחתי להראות לכם איך Shelf עובד. הנה סרטון של דקה: https://shelf.is/watch/he",
  },
  // Books of theirs that no catalogue has a cover for (sendCoverAsks).
  cover_missing: {
    version: 1,
    samples: ["Piranesi"],
    en: "Hi, it's Dewey from Shelf. Your book \"{{1}}\" has no cover on your shelf, because I couldn't find one. Send me a photo of the front and I'll add it.",
    he: "היי, כאן דיואי מ-Shelf. לספר שלכם \"{{1}}\" אין תמונת כריכה על המדף, כי לא מצאתי אחת. שלחו לי תמונה של הכריכה הקדמית ואוסיף אותה.",
  },
  covers_missing: {
    version: 1,
    samples: ["Piranesi, Dune, Walden and 2 more"],
    en: "Hi, it's Dewey from Shelf. Some of your books have no cover on your shelf, because I couldn't find one: {{1}}. Send me a photo of each front, one book at a time, and I'll add them.",
    he: "היי, כאן דיואי מ-Shelf. לכמה מהספרים שלכם אין תמונת כריכה על המדף, כי לא מצאתי: {{1}}. שלחו לי תמונה של כל כריכה קדמית, ספר אחד בכל תמונה, ואוסיף אותן.",
  },
  let_in: {
    version: 1,
    samples: [],
    en: "Hi, it's Dewey from Shelf. There's room for you now, so you're off the waitlist and your shelf is ready. What book are you reading? Text me the title or a photo.",
    he: "היי, כאן דיואי מ-Shelf. התפנה לכם מקום, אז יצאתם מרשימת ההמתנה והמדף שלכם מוכן. איזה ספר אתם קוראים? כתבו לי את השם או שלחו תמונה.",
  },
  // How an approved book changes hands (functions/arrangeHandover.ts, server/agent/handover.js).
  // An address or a door code is only ever sent in a chat, never inside approved wording: later
  // than a day after someone's last message they get a button that shows it (`hand:where`).
  pickup_ready: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:where:{{3}}", { en: "Show me where", he: "איפה הספר?" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} left \"{{2}}\", which you asked to borrow, for you to pick up. Tap below and I'll tell you where it is.",
    he: "היי, כאן דיואי מ-Shelf. הספר \"{{2}}\" שביקשתם לשאול מ-{{1}} מחכה לאיסוף. לחצו כאן ואכתוב לכם איפה הוא.",
  },
  // The lender asked to remind them (arrangeHandover, "remind").
  pickup_reminder: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:got:{{3}}", { en: "I picked it up", he: "אספתי את הספר" }], ["hand:where:{{3}}", { en: "Show me where", he: "איפה הספר?" }]],
    en: "Hi, it's Dewey from Shelf. A reminder from {{1}}: \"{{2}}\" is still waiting for you to pick up. Do you have it already, or shall I show you where it is?",
    he: "היי, כאן דיואי מ-Shelf. תזכורת מ-{{1}}: הספר \"{{2}}\" עדיין מחכה לכם לאיסוף. הוא כבר אצלכם, או שאכתוב לכם איפה הוא?",
  },
  // They haven't come for it: a courier instead, or cancel (arrangeHandover, "remind" with courier).
  courier_offer: {
    version: 2,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:courier:{{3}}", { en: "Yes, a courier", he: "כן, שליח" }], ["hand:cancel:{{3}}", { en: "Cancel my request", he: "לבטל את הבקשה" }], ["hand:got:{{3}}", { en: "I have it already", he: "הספר כבר אצלי" }]],
    en: "Hi, it's Dewey from Shelf. You haven't picked up \"{{2}}\" from {{1}} yet. It's still waiting for you, free to pick up. Would you like us to set up a courier for you? You'd pay what the courier costs. And if you don't need the book any more, that's fine, you can cancel.",
    he: "היי, כאן דיואי מ-Shelf. הספר \"{{2}}\" מ-{{1}} עוד לא נאסף. הוא עדיין מחכה לכם, והאיסוף בחינם. רוצים שנארגן לכם שליח? התשלום הוא רק מה שהשליח עולה. ואם כבר אין צורך בספר, זה בסדר, אפשר לבטל.",
  },
  // Nobody came for it (pickupNotices.ts): told a day before, then cancelled, and both are told.
  // Plain news about their own request: anything that sounds like an offer, Meta files as marketing.
  pickup_last_call: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:notyet:{{3}}", { en: "I still want it", he: "עדיין רוצים אותו" }], ["hand:got:{{3}}", { en: "I have it already", he: "הספר כבר אצלי" }], ["hand:cancel:{{3}}", { en: "Cancel my request", he: "לבטל את הבקשה" }]],
    en: "Hi, it's Dewey from Shelf. Your request to borrow \"{{2}}\" from {{1}}: the book is ready, and it hasn't been picked up yet. If I don't hear from you by tomorrow, the request will be cancelled.",
    he: "היי, כאן דיואי מ-Shelf. לגבי הבקשה שלכם לשאול את \"{{2}}\" מ-{{1}}: הספר מוכן ועוד לא נאסף. אם לא אשמע מכם עד מחר, הבקשה תבוטל.",
  },
  pickup_expired: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "3", "request"],
    buttons: [["hand:again:{{4}}", { en: "Request it again", he: "לבקש שוב" }], ["hand:got:{{4}}", { en: "I have it already", he: "הספר כבר אצלי" }]],
    en: "Hi, it's Dewey from Shelf. Your request to borrow \"{{2}}\" from {{1}} was cancelled, because the book waited {{3}} days and wasn't picked up. If you still need it, you can request it again.",
    he: "היי, כאן דיואי מ-Shelf. הבקשה שלכם לשאול את \"{{2}}\" מ-{{1}} בוטלה, כי הספר חיכה {{3}} ימים ולא נאסף. אם אתם עדיין צריכים אותו, אפשר לבקש שוב.",
  },
  pickup_not_collected: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "3", "request"],
    buttons: [["hand:got:{{4}}", { en: "They have it", he: "הספר כבר אצלם" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} didn't pick up your book \"{{2}}\" for {{3}} days, so I cancelled their request. You can take the book back in, and others can borrow it again.",
    he: "היי, כאן דיואי מ-Shelf. הספר שלכם \"{{2}}\" חיכה {{3}} ימים ל-{{1}} ולא נאסף, אז ביטלתי את הבקשה. אפשר להכניס את הספר בחזרה, ואחרים יכולים שוב לשאול אותו.",
  },
  courier_wanted: {
    version: 2,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} would like a courier to bring them \"{{2}}\". I can't book one yet, so please agree on a time and the price with them, and then order it.",
    he: "היי, כאן דיואי מ-Shelf. התקבלה בקשה מ-{{1}} לקבל את הספר \"{{2}}\" עם שליח. עוד אין לי אפשרות להזמין שליח, אז כדאי לתאם ביניכם זמן ומחיר, ואז להזמין.",
  },
  meet_suggested: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:where:{{3}}", { en: "Show me", he: "להציג" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} suggested a time and place to hand over \"{{2}}\". Tap below to see it and answer.",
    he: "היי, כאן דיואי מ-Shelf. התקבלה הצעה מ-{{1}} לזמן ולמקום למסירת הספר \"{{2}}\". לחצו כאן כדי לראות אותה ולענות.",
  },
  meet_agreed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} said yes to the time and place you suggested for handing over \"{{2}}\", so your plan is set.",
    he: "היי, כאן דיואי מ-Shelf. הזמן והמקום שהצעתם למסירת הספר \"{{2}}\" אושרו על ידי {{1}}, אז הכול מסודר.",
  },
  picked_up: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} picked up your book \"{{2}}\", so it's marked as lent now.",
    he: "היי, כאן דיואי מ-Shelf. הספר שלכם \"{{2}}\" נאסף על ידי {{1}}, ולכן הוא מסומן עכשיו כמושאל.",
  },
  // Has the book changed hands? (sendHandoverChecks), to the borrower and to the lender.
  got_book_check: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:got:{{3}}", { en: "Yes, I have it", he: "כן, הספר אצלי" }], ["hand:notyet:{{3}}", { en: "Not yet", he: "עוד לא" }]],
    en: "Hi, it's Dewey from Shelf. Do you have \"{{2}}\" from {{1}} yet? If you do, I'll note that it's with you.",
    he: "היי, כאן דיואי מ-Shelf. הספר \"{{2}}\" מ-{{1}} כבר אצלכם? אם כן, ארשום שהוא אצלכם.",
  },
  handed_over_check: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:handover:{{3}}", { en: "Yes", he: "כן" }], ["hand:notyet:{{3}}", { en: "Not yet", he: "עוד לא" }]],
    en: "Hi, it's Dewey from Shelf. Does {{1}} have your book \"{{2}}\" yet? If so, I'll mark it as lent for you.",
    he: "היי, כאן דיואי מ-Shelf. הספר שלכם \"{{2}}\" כבר אצל {{1}}? אם כן, אסמן אותו כמושאל.",
  },
  // A book is back (sendRatingAsks): one question to each of the two people. A bare number answers it.
  rate_borrower: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. {{1}} returned your book \"{{2}}\". How many stars would you give {{1}} as a borrower? Reply with a number from 1 to 5. {{1}} will see your rating.",
    he: "היי, כאן דיואי מ-Shelf. הספר שלכם \"{{2}}\" חזר מ-{{1}}. כמה כוכבים מגיעים ל-{{1}} על ההשאלה? השיבו במספר מ-1 עד 5. הדירוג יהיה גלוי ל-{{1}} ב-Shelf.",
  },
  rate_lender: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: "Hi, it's Dewey from Shelf. You returned \"{{2}}\" to {{1}}. How many stars would you give {{1}} as a lender? Reply with a number from 1 to 5. {{1}} will see your rating.",
    he: "היי, כאן דיואי מ-Shelf. החזרתם את הספר \"{{2}}\" ל-{{1}}. כמה כוכבים מגיעים ל-{{1}} על ההשאלה? השיבו במספר מ-1 עד 5. הדירוג יהיה גלוי ל-{{1}} ב-Shelf.",
  },
  handover: {
    version: 2,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["hand:pickup:{{3}}", { en: "Leave for pickup", he: "להשאיר לאיסוף", ar: "أتركه للاستلام", es: "Dejarlo listo", fr: "Le déposer", de: "Zum Abholen", hi: "कहीं रख दूँगा", pt: "Deixar para retirar", zh: "放在某处自取" }],
      ["hand:meet:{{3}}", { en: "Meet up", he: "להיפגש", ar: "نلتقي", es: "Quedar", fr: "Se retrouver", de: "Treffen", hi: "मिलकर", pt: "Encontrar", zh: "见面" }],
      ["lend:handover:{{3}}", { en: "I handed it over", he: "מסרתי את הספר", ar: "سلّمت الكتاب", es: "Ya lo entregué", fr: "Je l'ai remis", de: "Buch übergeben", hi: "किताब दे दी", pt: "Já entreguei", zh: "书已交给对方" }],
    ],
    en: "✓ {{1}} knows it's a yes. How should they get \"{{2}}\"? You can leave it somewhere for them to pick up, or meet, and I'll pass on the details.",
    he: "✓ הודעתי ל-{{1}} שאישרתם. איך למסור את \"{{2}}\"? אפשר להשאיר את הספר במקום שנוח לאסוף ממנו, או להיפגש, ואני אעביר את הפרטים.",
    ar: "✓ أخبرت {{1}} أنك وافقت. كيف تريد تسليم \"{{2}}\"؟ يمكنك تركه في مكان ما للاستلام، أو أن تلتقيا، وسأنقل التفاصيل.",
    es: "✓ {{1}} ya sabe que sí. ¿Cómo le das \"{{2}}\"? Puedes dejarlo en algún sitio para que lo recoja, o pueden quedar, y yo le paso los detalles.",
    fr: "✓ {{1}} sait que c'est oui. Comment lui remettre « {{2}} » ? Vous pouvez le laisser quelque part, ou vous retrouver, et je transmets les détails.",
    de: "✓ {{1}} weiß, dass du einverstanden bist. Wie soll „{{2}}“ übergeben werden? Du kannst es irgendwo zum Abholen hinterlegen, oder ihr trefft euch, und ich gebe alles weiter.",
    hi: "✓ {{1}} को आपकी हाँ पता है। \"{{2}}\" कैसे देंगे? आप उसे कहीं रख सकते हैं ताकि वे ले जाएँ, या मिल सकते हैं, और मैं जानकारी पहुँचा दूँगा।",
    pt: "✓ {{1}} já sabe que é sim. Como entregar \"{{2}}\"? Você pode deixar em algum lugar para retirada, ou vocês podem se encontrar, e eu passo os detalhes.",
    zh: "✓ {{1}} 知道你同意了。《{{2}}》怎么交给对方？可以放在某处等对方来取，也可以见面，我来转达。",
  },
  // Before a yes to someone who only came through the lender's invite link (server/agent/know.js).
  know_them: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "request"],
    buttons: [
      ["know:yes:{{2}}", { en: "Yes, I know them", he: "כן, יש היכרות", ar: "نعم، أعرفه", es: "Sí, nos conocemos", fr: "Oui, on se connaît", de: "Ja", hi: "हाँ", pt: "Sim, conheço", zh: "认识" }],
      ["know:no:{{2}}", { en: "No, I don't", he: "לא", ar: "لا", es: "No", fr: "Non", de: "Nein", hi: "नहीं", pt: "Não", zh: "不认识" }],
    ],
    en: "First, do you know {{1}}? They joined Shelf with your invite link. If not, you can ask for a deposit. Only you see your answer.",
    he: "רגע לפני שאני עונה: אתם מכירים את {{1}}? ההצטרפות ל-Shelf הייתה דרך קישור ההזמנה שלכם. אם לא, אפשר לבקש פיקדון. רק אתם רואים את התשובה.",
    ar: "أولًا، هل تعرف {{1}}؟ كان الانضمام إلى Shelf عبر رابط دعوتك. إن لم تكن بينكما معرفة، يمكنك طلب تأمين. أنت وحدك ترى إجابتك.",
    es: "Antes, ¿conoces a {{1}}? Se unió a Shelf con tu enlace de invitación. Si no, puedes pedir un depósito. Solo tú ves tu respuesta.",
    fr: "D'abord, connaissez-vous {{1}} ? Cette personne a rejoint Shelf avec votre lien d'invitation. Sinon, vous pouvez demander une caution. Vous seul voyez votre réponse.",
    de: "Vorher eine Frage: Kennst du {{1}}? Die Anmeldung bei Shelf kam über deinen Einladungslink. Falls nicht, kannst du um eine Kaution bitten. Nur du siehst deine Antwort.",
    hi: "पहले बताएँ, क्या आप {{1}} को जानते हैं? वे आपके आमंत्रण लिंक से Shelf पर आए। अगर नहीं, तो आप जमानत माँग सकते हैं। आपका जवाब सिर्फ़ आपको दिखता है।",
    pt: "Antes, você conhece {{1}}? A pessoa entrou no Shelf com seu link de convite. Se não, você pode pedir uma caução. Só você vê sua resposta.",
    zh: "先问一下，你认识 {{1}} 吗？对方是通过你的邀请链接加入 Shelf 的。如果不认识，可以要求押金。只有你能看到你的回答。",
  },
  // After a no.
  lend_unknown: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "לבקש פיקדון", ar: "طلب تأمين", es: "Pedir depósito", fr: "Demander caution", de: "Kaution verlangen", hi: "जमानत माँगें", pt: "Pedir caução", zh: "要求押金" }],
      ["know:anyway:{{3}}", { en: "Lend without one", he: "להשאיל בלי פיקדון", ar: "إعارة دون تأمين", es: "Prestar sin él", fr: "Prêter sans caution", de: "Ohne Kaution", hi: "बिना जमानत दें", pt: "Emprestar sem", zh: "不收押金" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "לדחות", ar: "رفض", es: "Rechazar", fr: "Refuser", de: "Ablehnen", hi: "मना करें", pt: "Recusar", zh: "拒绝" }],
    ],
    en: "OK, that stays between us. You can ask {{1}} for a deposit on \"{{2}}\": they save a card, and it's charged only if the book never comes back. What should I do?",
    he: "טוב, זה נשאר בינינו. אפשר לבקש פיקדון מ-{{1}} על \"{{2}}\": נשמר כרטיס, והוא מחויב רק אם הספר לא חוזר. מה לעשות?",
    ar: "حسنًا، يبقى هذا بيننا. يمكنك طلب تأمين من {{1}} على \"{{2}}\": تُحفظ بطاقة، ولا يُخصم منها إلا إذا لم يعُد الكتاب أبدًا. ماذا أفعل؟",
    es: "De acuerdo, queda entre nosotros. Puedes pedirle a {{1}} un depósito por \"{{2}}\": guarda una tarjeta y solo se le cobra si el libro nunca vuelve. ¿Qué hago?",
    fr: "D'accord, cela reste entre nous. Vous pouvez demander à {{1}} une caution pour « {{2}} » : une carte est enregistrée, et débitée seulement si le livre ne revient jamais. Que dois-je faire ?",
    de: "Gut, das bleibt unter uns. Du kannst {{1}} um eine Kaution für „{{2}}“ bitten: Es wird eine Karte hinterlegt und nur belastet, wenn das Buch nie zurückkommt. Was soll ich tun?",
    hi: "ठीक है, यह हमारे बीच रहेगा। आप {{1}} से \"{{2}}\" के लिए जमानत माँग सकते हैं: वे एक कार्ड सेव करते हैं, और पैसा तभी कटता है जब किताब कभी वापस न आए। क्या करूँ?",
    pt: "Certo, isso fica entre nós. Você pode pedir a {{1}} uma caução por \"{{2}}\": a pessoa salva um cartão, e ele só é cobrado se o livro nunca voltar. O que eu faço?",
    zh: "好的，这件事只有我们知道。你可以就《{{2}}》向 {{1}} 要求押金：对方保存一张银行卡，只有书一直没还才会扣款。要怎么做？",
  },
  // A yes to a reader nearby, who is asked for a deposit unless the lender takes it off (server/agent/know.js).
  lend_nearby: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "לבקש פיקדון", ar: "طلب تأمين", es: "Pedir depósito", fr: "Demander caution", de: "Kaution verlangen", hi: "जमानत माँगें", pt: "Pedir caução", zh: "要求押金" }],
      ["know:anyway:{{3}}", { en: "Lend without one", he: "להשאיל בלי פיקדון", ar: "إعارة دون تأمين", es: "Prestar sin él", fr: "Prêter sans caution", de: "Ohne Kaution", hi: "बिना जमानत दें", pt: "Emprestar sem", zh: "不收押金" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "לדחות", ar: "رفض", es: "Rechazar", fr: "Refuser", de: "Ablehnen", hi: "मना करें", pt: "Recusar", zh: "拒绝" }],
    ],
    en: "{{1}} lives near you, and you aren't friends on Shelf, so I'd ask for a deposit on \"{{2}}\": they save a card, and it's charged only if the book never comes back. Shall I?",
    he: "{{1}} גר או גרה בסביבה שלכם, ואתם לא חברים ב-Shelf, אז כדאי לבקש פיקדון על \"{{2}}\": נשמר כרטיס, והוא מחויב רק אם הספר לא חוזר. לבקש?",
    ar: "{{1}} من سكان منطقتك ولستما صديقين على Shelf، لذا أقترح طلب تأمين على \"{{2}}\": تُحفظ بطاقة، ولا يُخصم منها إلا إذا لم يعُد الكتاب أبدًا. هل أطلبه؟",
    es: "{{1}} vive cerca de ti y no son amigos en Shelf, así que yo pediría un depósito por \"{{2}}\": guarda una tarjeta y solo se le cobra si el libro nunca vuelve. ¿Lo pido?",
    fr: "{{1}} habite près de chez vous et vous n'êtes pas amis sur Shelf : je demanderais donc une caution pour « {{2}} ». Une carte est enregistrée, et débitée seulement si le livre ne revient jamais. Je la demande ?",
    de: "{{1}} wohnt in deiner Nähe, und ihr seid auf Shelf nicht befreundet. Ich würde deshalb um eine Kaution für „{{2}}“ bitten: Es wird eine Karte hinterlegt und nur belastet, wenn das Buch nie zurückkommt. Soll ich?",
    hi: "{{1}} आपके आसपास रहते हैं और Shelf पर आपके दोस्त नहीं हैं, इसलिए मैं \"{{2}}\" के लिए जमानत माँगने की सलाह दूँगा: वे एक कार्ड सेव करते हैं, और पैसा तभी कटता है जब किताब कभी वापस न आए। माँगूँ?",
    pt: "{{1}} mora perto de você e vocês não são amigos no Shelf, então eu pediria uma caução por \"{{2}}\": a pessoa salva um cartão, e ele só é cobrado se o livro nunca voltar. Posso pedir?",
    zh: "{{1}} 住在你附近，你们在 Shelf 上还不是好友，所以我建议就《{{2}}》要求押金：对方保存一张银行卡，只有书一直没还才会扣款。要我提出吗？",
  },
  // The same as handover, for someone the lender doesn't know: meeting comes first.
  handover_unknown: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["hand:meet:{{3}}", { en: "Meet up", he: "להיפגש", ar: "نلتقي", es: "Quedar", fr: "Se retrouver", de: "Treffen", hi: "मिलकर", pt: "Encontrar", zh: "见面" }],
      ["hand:pickup:{{3}}", { en: "Leave for pickup", he: "להשאיר לאיסוף", ar: "أتركه للاستلام", es: "Dejarlo listo", fr: "Le déposer", de: "Zum Abholen", hi: "कहीं रख दूँगा", pt: "Deixar para retirar", zh: "放在某处自取" }],
      ["lend:handover:{{3}}", { en: "I handed it over", he: "מסרתי את הספר", ar: "سلّمت الكتاب", es: "Ya lo entregué", fr: "Je l'ai remis", de: "Buch übergeben", hi: "किताब दे दी", pt: "Já entreguei", zh: "书已交给对方" }],
    ],
    en: "✓ {{1}} knows it's a yes. How should they get \"{{2}}\"? You can meet, or leave it somewhere for them to pick up, and I'll pass on the details.",
    he: "✓ הודעתי ל-{{1}} שאישרתם. איך למסור את \"{{2}}\"? אפשר להיפגש, או להשאיר את הספר במקום שנוח לאסוף ממנו, ואני אעביר את הפרטים.",
    ar: "✓ أخبرت {{1}} أنك وافقت. كيف تريد تسليم \"{{2}}\"؟ يمكن أن تلتقيا، أو أن تتركه في مكان ما للاستلام، وسأنقل التفاصيل.",
    es: "✓ {{1}} ya sabe que sí. ¿Cómo le das \"{{2}}\"? Pueden quedar, o puedes dejarlo en algún sitio para que lo recoja, y yo le paso los detalles.",
    fr: "✓ {{1}} sait que c'est oui. Comment lui remettre « {{2}} » ? Vous pouvez vous retrouver, ou le laisser quelque part, et je transmets les détails.",
    de: "✓ {{1}} weiß, dass du einverstanden bist. Wie soll „{{2}}“ übergeben werden? Ihr könnt euch treffen, oder du hinterlegst es irgendwo zum Abholen, und ich gebe alles weiter.",
    hi: "✓ {{1}} को आपकी हाँ पता है। \"{{2}}\" कैसे देंगे? आप मिल सकते हैं, या उसे कहीं रख सकते हैं ताकि वे ले जाएँ, और मैं जानकारी पहुँचा दूँगा।",
    pt: "✓ {{1}} já sabe que é sim. Como entregar \"{{2}}\"? Vocês podem se encontrar, ou você pode deixar em algum lugar para retirada, e eu passo os detalhes.",
    zh: "✓ {{1}} 知道你同意了。《{{2}}》怎么交给对方？可以见面，也可以放在某处等对方来取，我来转达。",
  },
  // The same question when they have more than one book waiting, about the latest.
  handover_latest: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["hand:pickup:{{3}}", { en: "Leave for pickup", he: "להשאיר לאיסוף", ar: "أتركه للاستلام", es: "Dejarlo listo", fr: "Le déposer", de: "Zum Abholen", hi: "कहीं रख दूँगा", pt: "Deixar para retirar", zh: "放在某处自取" }],
      ["hand:meet:{{3}}", { en: "Meet up", he: "להיפגש", ar: "نلتقي", es: "Quedar", fr: "Se retrouver", de: "Treffen", hi: "मिलकर", pt: "Encontrar", zh: "见面" }],
      ["lend:handover:{{3}}", { en: "I handed it over", he: "מסרתי את הספר", ar: "سلّمت الكتاب", es: "Ya lo entregué", fr: "Je l'ai remis", de: "Buch übergeben", hi: "किताब दे दी", pt: "Já entreguei", zh: "书已交给对方" }],
    ],
    en: "How should {{1}} get \"{{2}}\"? You can leave it somewhere for them to pick up, or meet, and I'll pass on the details. If you meant another book, tell me which.",
    he: "איך למסור ל-{{1}} את \"{{2}}\"? אפשר להשאיר את הספר במקום שנוח לאסוף ממנו, או להיפגש, ואני אעביר את הפרטים. התכוונתם לספר אחר? כתבו לי איזה.",
    ar: "كيف تريد تسليم \"{{2}}\" إلى {{1}}؟ يمكنك تركه في مكان ما للاستلام، أو أن تلتقيا، وسأنقل التفاصيل. إن كنت تقصد كتابًا آخر، فأخبرني أي كتاب.",
    es: "¿Cómo le das \"{{2}}\" a {{1}}? Puedes dejarlo en algún sitio para que lo recoja, o pueden quedar, y yo le paso los detalles. Si hablabas de otro libro, dime cuál.",
    fr: "Comment remettre « {{2}} » à {{1}} ? Vous pouvez le laisser quelque part, ou vous retrouver, et je transmets les détails. Si vous parliez d'un autre livre, dites-moi lequel.",
    de: "Wie soll {{1}} „{{2}}“ bekommen? Du kannst es irgendwo zum Abholen hinterlegen, oder ihr trefft euch, und ich gebe alles weiter. Falls du ein anderes Buch meinst, sag mir welches.",
    hi: "{{1}} को \"{{2}}\" कैसे देंगे? आप उसे कहीं रख सकते हैं ताकि वे ले जाएँ, या मिल सकते हैं, और मैं जानकारी पहुँचा दूँगा। अगर आप किसी और किताब की बात कर रहे थे, तो बताएँ कौन सी।",
    pt: "Como entregar \"{{2}}\" para {{1}}? Você pode deixar em algum lugar para retirada, ou vocês podem se encontrar, e eu passo os detalhes. Se for outro livro, me diga qual.",
    zh: "《{{2}}》怎么交给 {{1}}？可以放在某处等对方来取，也可以见面，我来转达。如果你说的是另一本书，请告诉我是哪本。",
  },
  // {{3}} is what the other person wrote (functions/shared/handover.ts).
  handover_pickup: {
    version: 1,
    sessionOnly: true,
    long: [3],
    samples: ["Noa Levi", "Piranesi", "12 Garden Street, on the shelf by the front door. The building code is 1234", "request"],
    buttons: [["hand:got:{{4}}", { en: "I picked it up", he: "אספתי את הספר", ar: "استلمت الكتاب", es: "Ya lo recogí", fr: "Je l'ai récupéré", de: "Ich habe es", hi: "किताब ले ली", pt: "Já peguei", zh: "我取到了" }]],
    en: "📚 {{1}} left \"{{2}}\" for you to pick up:\n\n{{3}}\n\nTap below once you have it.",
    he: "📚 הספר \"{{2}}\" מ-{{1}} מחכה לכם לאיסוף:\n\n{{3}}\n\nאחרי שתאספו אותו, לחצו כאן.",
    ar: "📚 ترك {{1}} كتاب \"{{2}}\" لتستلمه:\n\n{{3}}\n\nاضغط أدناه بعد استلامه.",
    es: "📚 {{1}} dejó \"{{2}}\" para que lo recojas:\n\n{{3}}\n\nToca abajo cuando lo tengas.",
    fr: "📚 {{1}} vous a laissé « {{2}} » :\n\n{{3}}\n\nTouchez ci-dessous une fois que vous l'avez.",
    de: "📚 {{1}} hat „{{2}}“ für dich zum Abholen hinterlegt:\n\n{{3}}\n\nTipp unten, sobald du es hast.",
    hi: "📚 {{1}} ने \"{{2}}\" आपके लिए रखी है:\n\n{{3}}\n\nकिताब मिल जाने पर नीचे टैप करें।",
    pt: "📚 {{1}} deixou \"{{2}}\" para você retirar:\n\n{{3}}\n\nToque abaixo quando estiver com ele.",
    zh: "📚 {{1}} 把《{{2}}》留给你自取：\n\n{{3}}\n\n拿到后请点下面的按钮。",
  },
  handover_meet: {
    version: 1,
    sessionOnly: true,
    long: [3],
    samples: ["Noa Levi", "Piranesi", "Sunday at 6, at the café on the corner", "request"],
    buttons: [
      ["hand:ok:{{4}}", { en: "That works", he: "מתאים לי", ar: "يناسبني", es: "Me va bien", fr: "Ça me va", de: "Passt mir", hi: "ठीक है", pt: "Para mim dá", zh: "可以" }],
      ["hand:other:{{4}}", { en: "Suggest another", he: "להציע משהו אחר", ar: "اقتراح آخر", es: "Proponer otro", fr: "Proposer autre chose", de: "Anderer Vorschlag", hi: "कुछ और सुझाएँ", pt: "Sugerir outro", zh: "换个时间地点" }],
    ],
    en: "📚 {{1}} suggests this for handing over \"{{2}}\":\n\n{{3}}\n\nDoes that work for you?",
    he: "📚 הצעה מ-{{1}} למסירת הספר \"{{2}}\":\n\n{{3}}\n\nמתאים לכם?",
    ar: "📚 يقترح {{1}} هذا لتسليم \"{{2}}\":\n\n{{3}}\n\nهل يناسبك؟",
    es: "📚 {{1}} propone esto para la entrega de \"{{2}}\":\n\n{{3}}\n\n¿Te va bien?",
    fr: "📚 {{1}} propose ceci pour la remise de « {{2}} » :\n\n{{3}}\n\nCela vous convient ?",
    de: "📚 {{1}} schlägt für die Übergabe von „{{2}}“ vor:\n\n{{3}}\n\nPasst dir das?",
    hi: "📚 \"{{2}}\" देने-लेने के लिए {{1}} का सुझाव:\n\n{{3}}\n\nक्या यह आपके लिए ठीक है?",
    pt: "📚 {{1}} sugere isto para a entrega de \"{{2}}\":\n\n{{3}}\n\nFunciona para você?",
    zh: "📚 关于《{{2}}》的交接，{{1}} 建议：\n\n{{3}}\n\n这样可以吗？",
  },
};

// The languages every template is written in, submitted to Meta one by one. The
// session-only templates need no approval, so they're in all of Shelf's languages.
export const LANGS = ["en", "he"];
const META_LANG = { pt: "pt_BR", zh: "zh_CN" };
export const templateName = (kind, lang) => `shelf_${kind}_${lang}_v${TEMPLATES[kind].version}`;

// Everyone who gets an alert has written to Dewey before, so he doesn't introduce himself again.
// The approved wording has to stay as it is, so this is for people who wrote in the last 24 hours.
const INTRO = /^(?:Hi, it's Dewey from Shelf|היי, כאן דיואי מ-Shelf)\. /;
export const chatBody = (kind, lang) => TEMPLATES[kind][lang].replace(INTRO, "");
export const chatName = (kind, lang) => `${templateName(kind, lang)}_chat`;

// The Twilio Content API body for one template. chat: the same without the introduction,
// which needs no approval.
export function templateContent(kind, lang, { chat = false } = {}) {
  const d = TEMPLATES[kind];
  const page = (Deno.env.get("APP_URL") || "https://shelf.is").replace(/^https?:\/\//, "") + "/privacy";
  const body = (chat ? chatBody(kind, lang) : d[lang]).replace("{page}", page);
  return {
    friendly_name: chat ? chatName(kind, lang) : templateName(kind, lang),
    language: META_LANG[lang] || lang,
    variables: Object.fromEntries(d.samples.map((s, i) => [String(i + 1), s])),
    types: d.buttons
      ? { "twilio/quick-reply": { body, actions: d.buttons.map(([id, title]) => ({ type: "QUICK_REPLY", title: title[lang], id })) } }
      : { "twilio/text": { body } },
  };
}

// A session-only message as one of Dewey's replies: { text, buttons, template }. /agent-sim shows
// the text and buttons, WhatsApp gets the template (api/agent/twilio.js).
export function templateReply(kind, lang, values) {
  const d = TEMPLATES[kind];
  const fill = (s) => s.replace(/\{\{(\d+)\}\}/g, (_, n) => String(values[n - 1] ?? ""));
  const to = d[lang] ? lang : "en";
  return { text: fill(d[to]), buttons: d.buttons.map(([id, title]) => ({ id: fill(id), title: title[to] })), template: { kind, values, lang: to } };
}
