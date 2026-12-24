const TEMPLATES = {
  borrow_request: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }], ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} asked to borrow your book "{{2}}". Would you like to lend it?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05DC\u05D0\u05E9\u05E8 \u05D0\u05EA \u05D4\u05D4\u05E9\u05D0\u05DC\u05D4?'
  },
  request_approved: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} approved your request to borrow "{{2}}". Please arrange a time with them to pick it up.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05D0\u05D5\u05E9\u05E8\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05EA\u05D0\u05DD \u05D1\u05D9\u05E0\u05D9\u05DB\u05DD \u05DE\u05EA\u05D9 \u05DC\u05D0\u05E1\u05D5\u05E3 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8.'
  },
  request_declined: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} can't lend you "{{2}}" right now, so your borrow request is closed.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05E0\u05D3\u05D7\u05EA\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D9\u05D0 \u05E0\u05E1\u05D2\u05E8\u05D4.'
  },
  request_declined_note: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "I'm still reading it, ask me next month"],
    en: `Hi, it's Dewey from Shelf. {{1}} can't lend you "{{2}}" right now, so your borrow request is closed. Their note: "{{3}}".`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05E0\u05D3\u05D7\u05EA\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D9\u05D0 \u05E0\u05E1\u05D2\u05E8\u05D4. \u05D4\u05D4\u05E2\u05E8\u05D4 \u05E9\u05E6\u05D5\u05E8\u05E4\u05D4: "{{3}}".'
  },
  due_soon: {
    version: 1,
    samples: ["Piranesi", "Noa Levi", "Sunday, January 10"],
    en: `Hi, it's Dewey from Shelf. A reminder that "{{1}}", which you borrowed from {{2}}, is due back on {{3}}. If you need more time, please ask them.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05EA\u05D6\u05DB\u05D5\u05E8\u05EA: \u05D4\u05E1\u05E4\u05E8 "{{1}}" \u05E9\u05E9\u05D0\u05DC\u05EA\u05DD \u05DE-{{2}} \u05E6\u05E8\u05D9\u05DA \u05DC\u05D7\u05D6\u05D5\u05E8 \u05E2\u05D3 {{3}}. \u05D0\u05DD \u05E6\u05E8\u05D9\u05DA \u05E2\u05D5\u05D3 \u05D6\u05DE\u05DF, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA.'
  },
  due_today: {
    version: 1,
    samples: ["Piranesi", "Noa Levi"],
    en: `Hi, it's Dewey from Shelf. "{{1}}", which you borrowed from {{2}}, is due back today. If you need more time, please ask them.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 "{{1}}" \u05E9\u05E9\u05D0\u05DC\u05EA\u05DD \u05DE-{{2}} \u05E6\u05E8\u05D9\u05DA \u05DC\u05D7\u05D6\u05D5\u05E8 \u05D4\u05D9\u05D5\u05DD. \u05D0\u05DD \u05E6\u05E8\u05D9\u05DA \u05E2\u05D5\u05D3 \u05D6\u05DE\u05DF, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05D9\u05E9\u05D9\u05E8\u05D5\u05EA.'
  },
  overdue: {
    version: 1,
    samples: ["Piranesi", "Noa Levi", "Sunday, January 10"],
    en: `Hi, it's Dewey from Shelf. "{{1}}", which you borrowed from {{2}}, was due back on {{3}}. Please return it when you can, or ask them for more time.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 "{{1}}" \u05E9\u05E9\u05D0\u05DC\u05EA\u05DD \u05DE-{{2}} \u05D4\u05D9\u05D4 \u05D0\u05DE\u05D5\u05E8 \u05DC\u05D7\u05D6\u05D5\u05E8 \u05E2\u05D3 {{3}}. \u05E0\u05D0 \u05DC\u05D4\u05D7\u05D6\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5 \u05DB\u05E9\u05D0\u05E4\u05E9\u05E8, \u05D0\u05D5 \u05DC\u05D1\u05E7\u05E9 \u05E2\u05D5\u05D3 \u05D6\u05DE\u05DF.'
  },
  book_back: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/book/123"],
    en: `Hi, it's Dewey from Shelf. You asked me to tell you when "{{1}}" is available to borrow again, and now it is. You can request it at {{2}} on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05D9\u05E7\u05E9\u05EA\u05DD \u05E9\u05D0\u05D5\u05D3\u05D9\u05E2 \u05DC\u05DB\u05DD \u05DB\u05E9\u05D0\u05E4\u05E9\u05E8 \u05D9\u05D4\u05D9\u05D4 \u05E9\u05D5\u05D1 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{1}}", \u05D5\u05E2\u05DB\u05E9\u05D9\u05D5 \u05D0\u05E4\u05E9\u05E8. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{2}} \u05D1\u05D0\u05EA\u05E8.'
  },
  // A friend or group invite was used (server/agent/invite.js).
  invite_joined: {
    version: 1,
    samples: ["Noa Levi"],
    en: `Hi, it's Dewey from Shelf. {{1}} joined through your invite link and can now see your books. To undo it, reply "remove" and their name.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA \u05D7\u05D3\u05E9\u05D4 \u05D3\u05E8\u05DA \u05E7\u05D9\u05E9\u05D5\u05E8 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05DC\u05DB\u05DD: {{1}}. \u05DE\u05E2\u05DB\u05E9\u05D9\u05D5 \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC\u05DB\u05DD \u05D2\u05DC\u05D5\u05D9\u05D9\u05DD \u05E9\u05DD. \u05DB\u05D3\u05D9 \u05DC\u05D1\u05D8\u05DC, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E9\u05D9\u05D1 "\u05DC\u05D4\u05E1\u05D9\u05E8" \u05D5\u05D0\u05EA \u05D4\u05E9\u05DD.'
  },
  // Deposits (functions/shared/deposits.ts): only between people who aren't friends.
  borrow_request_deposit: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:approve:{{3}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }],
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "\u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]
    ],
    en: `Hi, it's Dewey from Shelf. {{1}} asked to borrow your book "{{2}}". You aren't friends on Shelf yet, so you can ask for a deposit: they save a card, and it's charged only if the book never comes back. Would you like to lend it?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DE\u05DA \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05D0\u05EA\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05DC\u05D0 \u05D7\u05D1\u05E8\u05D9\u05DD \u05D1-Shelf, \u05D0\u05D6 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF: \u05E9\u05D5\u05DE\u05E8\u05D9\u05DD \u05DB\u05E8\u05D8\u05D9\u05E1, \u05D5\u05D4\u05D5\u05D0 \u05DE\u05D7\u05D5\u05D9\u05D1 \u05E8\u05E7 \u05D0\u05DD \u05D4\u05E1\u05E4\u05E8 \u05DC\u05D0 \u05D7\u05D5\u05D6\u05E8. \u05DC\u05D0\u05E9\u05E8 \u05D0\u05EA \u05D4\u05D4\u05E9\u05D0\u05DC\u05D4?'
  },
  deposit_card_needed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20", "deposit"],
    buttons: [["deposit:card:{{4}}", { en: "Save a card", he: "\u05DC\u05E9\u05DE\u05D5\u05E8 \u05DB\u05E8\u05D8\u05D9\u05E1" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} approved your request to borrow "{{2}}" and asked for a {{3}} deposit. Save a card to go ahead. Nothing is charged unless the book never comes back.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DA \u05D0\u05D5\u05E9\u05E8\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}: \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05E2\u05DD \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05E9\u05DC {{3}}. \u05DB\u05D3\u05D9 \u05DC\u05D4\u05DE\u05E9\u05D9\u05DA \u05E6\u05E8\u05D9\u05DA \u05DC\u05E9\u05DE\u05D5\u05E8 \u05DB\u05E8\u05D8\u05D9\u05E1. \u05DC\u05D0 \u05D9\u05D4\u05D9\u05D4 \u05D7\u05D9\u05D5\u05D1, \u05D0\u05DC\u05D0 \u05D0\u05DD \u05D4\u05E1\u05E4\u05E8 \u05DC\u05D0 \u05D9\u05D7\u05D6\u05D5\u05E8.'
  },
  deposit_card_saved: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:handover:{{3}}", { en: "I handed it over", he: "\u05DE\u05E1\u05E8\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} saved a card for the deposit on "{{2}}", so you can hand the book over. Tap below once you have.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05E0\u05E9\u05DE\u05E8 \u05DB\u05E8\u05D8\u05D9\u05E1 \u05DC\u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D5\u05D0\u05E4\u05E9\u05E8 \u05DC\u05DE\u05E1\u05D5\u05E8 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05D0\u05D7\u05E8\u05D9 \u05D4\u05DE\u05E1\u05D9\u05E8\u05D4, \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF.'
  },
  deposit_return_reported: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "deposit"],
    buttons: [["deposit:back:{{3}}", { en: "I have it back", he: "\u05D4\u05E1\u05E4\u05E8 \u05D7\u05D6\u05E8 \u05D0\u05DC\u05D9\u05D9" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} says your book "{{2}}" is back with you. Tap below to confirm, and I'll release the deposit.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05E7\u05D9\u05D1\u05DC\u05E0\u05D5 \u05E2\u05D3\u05DB\u05D5\u05DF \u05DE-{{1}} \u05E9\u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D7\u05D6\u05E8 \u05D0\u05DC\u05D9\u05DA. \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05DC\u05D0\u05D9\u05E9\u05D5\u05E8, \u05D5\u05D4\u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05D9\u05E9\u05D5\u05D7\u05E8\u05E8.'
  },
  deposit_claimed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20", "Sunday, January 10", "deposit"],
    buttons: [["deposit:returned:{{5}}", { en: "I returned it", he: "\u05D4\u05D7\u05D6\u05E8\u05EA\u05D9 \u05D0\u05D5\u05EA\u05D5" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} says "{{2}}" never came back. Your card will be charged {{3}} on {{4}} unless you return the book. If you already returned it, tap below and a person will look into it.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05E4\u05D9 {{1}}, \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05DC\u05D0 \u05D7\u05D6\u05E8. \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E9\u05DC\u05DA \u05D9\u05D7\u05D5\u05D9\u05D1 \u05D1-{{3}} \u05D1\u05EA\u05D0\u05E8\u05D9\u05DA {{4}}, \u05D0\u05DC\u05D0 \u05D0\u05DD \u05D4\u05E1\u05E4\u05E8 \u05D9\u05D5\u05D7\u05D6\u05E8. \u05D0\u05DD \u05DB\u05D1\u05E8 \u05D4\u05D7\u05D6\u05E8\u05EA \u05D0\u05D5\u05EA\u05D5, \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05D5\u05D0\u05D3\u05DD \u05DE\u05D4\u05E6\u05D5\u05D5\u05EA \u05D9\u05D1\u05D3\u05D5\u05E7.'
  },
  deposit_charged_borrower: {
    version: 1,
    samples: ["Piranesi", "$20"],
    en: `Hi, it's Dewey from Shelf. "{{1}}" wasn't returned, so your card was charged {{2}} for a new copy. If that's a mistake, write to hello@shelf.is.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 "{{1}}" \u05DC\u05D0 \u05D4\u05D5\u05D7\u05D6\u05E8, \u05D5\u05DC\u05DB\u05DF \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E9\u05DC\u05DA \u05D7\u05D5\u05D9\u05D1 \u05D1-{{2}} \u05E2\u05D1\u05D5\u05E8 \u05E2\u05D5\u05EA\u05E7 \u05D7\u05D3\u05E9. \u05D0\u05DD \u05D6\u05D5 \u05D8\u05E2\u05D5\u05EA, \u05DB\u05EA\u05D1\u05D5 \u05D0\u05DC hello@shelf.is.'
  },
  deposit_charged_lender: {
    version: 1,
    samples: ["Piranesi"],
    en: `Hi, it's Dewey from Shelf. The deposit for "{{1}}" was charged, and we'll order you a new copy. We'll write to you to arrange delivery.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05E2\u05DC "{{1}}" \u05D7\u05D5\u05D9\u05D1, \u05D5\u05E0\u05D6\u05DE\u05D9\u05DF \u05E2\u05D1\u05D5\u05E8\u05DA \u05E2\u05D5\u05EA\u05E7 \u05D7\u05D3\u05E9. \u05E0\u05DB\u05EA\u05D5\u05D1 \u05DC\u05DA \u05DB\u05D3\u05D9 \u05DC\u05EA\u05D0\u05DD \u05D0\u05EA \u05D4\u05DE\u05E9\u05DC\u05D5\u05D7.'
  },
  handover: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:handover:{{3}}", { en: "I handed it over", he: "\u05DE\u05E1\u05E8\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8" }]],
    en: `\u2713 I told {{1}} it's a yes. Once you've given them "{{2}}", tap below and I'll mark it as lent.`,
    he: '\u2713 \u05D4\u05D5\u05D3\u05E2\u05EA\u05D9 \u05DC-{{1}} \u05E9\u05D0\u05D9\u05E9\u05E8\u05EA\u05DD. \u05D0\u05D7\u05E8\u05D9 \u05E9\u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D9\u05D9\u05DE\u05E1\u05E8, \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05D5\u05D0\u05E1\u05DE\u05DF \u05D0\u05D5\u05EA\u05D5 \u05DB\u05DE\u05D5\u05E9\u05D0\u05DC.'
  },
  // Dewey's first message: what Shelf is, and two choices (server/agent/conversation.js).
  welcome: {
    version: 1,
    sessionOnly: true,
    samples: [],
    buttons: [["dewey:find", { en: "Find a book", he: "\u05DC\u05DE\u05E6\u05D5\u05D0 \u05E1\u05E4\u05E8" }], ["dewey:lend", { en: "Lend my books", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD" }]],
    en: "Hi, I'm Dewey \u{1F913}, Shelf's librarian. Shelf lets friends and groups borrow each other's books. Tell me what you want to read and I'll see who has it, or lend your own and I'll keep track of who has them. What would you like to do?",
    he: "\u05D4\u05D9\u05D9, \u05D0\u05E0\u05D9 \u05D3\u05D9\u05D5\u05D0\u05D9 \u{1F913}, \u05D4\u05E1\u05E4\u05E8\u05DF \u05E9\u05DC Shelf. \u05D1-Shelf \u05D7\u05D1\u05E8\u05D9\u05DD \u05D5\u05E7\u05D1\u05D5\u05E6\u05D5\u05EA \u05E9\u05D5\u05D0\u05DC\u05D9\u05DD \u05E1\u05E4\u05E8\u05D9\u05DD \u05D6\u05D4 \u05DE\u05D6\u05D4. \u05E1\u05E4\u05E8\u05D5 \u05DC\u05D9 \u05DE\u05D4 \u05D1\u05D0 \u05DC\u05DB\u05DD \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D5\u05D0\u05D1\u05D3\u05D5\u05E7 \u05DC\u05DE\u05D9 \u05D9\u05E9, \u05D0\u05D5 \u05D4\u05E9\u05D0\u05D9\u05DC\u05D5 \u05E1\u05E4\u05E8\u05D9\u05DD \u05DE\u05E9\u05DC\u05DB\u05DD \u05D5\u05D0\u05E2\u05E7\u05D5\u05D1 \u05D0\u05D7\u05E8\u05D9 \u05DE\u05D9 \u05DE\u05D7\u05D6\u05D9\u05E7 \u05D1\u05D4\u05DD. \u05DE\u05D4 \u05EA\u05E8\u05E6\u05D5 \u05DC\u05E2\u05E9\u05D5\u05EA?"
  }
};
const LANGS = ["en", "he"];
const templateName = (kind, lang) => `shelf_${kind}_${lang}_v${TEMPLATES[kind].version}`;
function templateContent(kind, lang) {
  const d = TEMPLATES[kind];
  const body = d[lang];
  return {
    friendly_name: templateName(kind, lang),
    language: lang,
    variables: Object.fromEntries(d.samples.map((s, i) => [String(i + 1), s])),
    types: d.buttons ? { "twilio/quick-reply": { body, actions: d.buttons.map(([id, title]) => ({ type: "QUICK_REPLY", title: title[lang], id })) } } : { "twilio/text": { body } }
  };
}
export {
  LANGS,
  TEMPLATES,
  templateContent,
  templateName
};
