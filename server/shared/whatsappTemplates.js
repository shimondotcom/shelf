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
  // More time with a book (handleExtensionRequest, extendLoan).
  extension_request: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "Sunday, January 10", "request"],
    buttons: [["extend:approve:{{4}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }], ["extend:reject:{{4}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} asked to keep your book "{{2}}" until {{3}}. Would you like to approve?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05D4\u05D7\u05D6\u05D9\u05E7 \u05D1\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{2}}" \u05E2\u05D3 {{3}}. \u05DC\u05D0\u05E9\u05E8?'
  },
  extension_approved: {
    version: 2,
    samples: ["Noa Levi", "Piranesi", "Sunday, January 10"],
    en: `Hi, it's Dewey from Shelf. {{1}} gave you more time with "{{2}}". Please return it by {{3}} at the latest.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05E7\u05D9\u05D1\u05DC\u05EA\u05DD \u05E2\u05D5\u05D3 \u05D6\u05DE\u05DF \u05DE-{{1}} \u05E2\u05DD \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05E0\u05D0 \u05DC\u05D4\u05D7\u05D6\u05D9\u05E8 \u05D0\u05D5\u05EA\u05D5 \u05E2\u05D3 {{3}} \u05DC\u05DB\u05DC \u05D4\u05DE\u05D0\u05D5\u05D7\u05E8.'
  },
  extension_declined: {
    version: 2,
    samples: ["Noa Levi", "Piranesi", "Sunday, January 10"],
    en: `Hi, it's Dewey from Shelf. {{1}} can't give you more time with "{{2}}". It's still due back on {{3}}, as agreed.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E2\u05D5\u05D3 \u05D6\u05DE\u05DF \u05E2\u05DD "{{2}}" \u05DC\u05D0 \u05D0\u05D5\u05E9\u05E8\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}. \u05DE\u05D5\u05E2\u05D3 \u05D4\u05D4\u05D7\u05D6\u05E8\u05D4 \u05E0\u05E9\u05D0\u05E8 {{3}}, \u05DB\u05E4\u05D9 \u05E9\u05E1\u05D5\u05DB\u05DD.'
  },
  // A book someone asked Dewey to look out for (sendWishAlerts).
  wish_found: {
    version: 1,
    samples: ["Piranesi", "Noa Levi", "wish"],
    buttons: [["wish:ask:{{3}}", { en: "Ask to borrow", he: "\u05DC\u05D1\u05E7\u05E9 \u05DC\u05E9\u05D0\u05D5\u05DC" }]],
    en: `Hi, it's Dewey from Shelf. You asked me to look out for "{{1}}", and {{2}} has it to lend. Want me to ask to borrow it?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05D9\u05E7\u05E9\u05EA\u05DD \u05E9\u05D0\u05D7\u05E4\u05E9 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DB\u05DD \u05D0\u05EA "{{1}}", \u05D5\u05D4\u05E1\u05E4\u05E8 \u05E0\u05DE\u05E6\u05D0 \u05D0\u05E6\u05DC {{2}} \u05D5\u05E4\u05E0\u05D5\u05D9 \u05DC\u05D4\u05E9\u05D0\u05DC\u05D4. \u05DC\u05D1\u05E7\u05E9 \u05D0\u05D5\u05EA\u05D5 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DB\u05DD?'
  },
  book_back: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/book/123"],
    en: `Hi, it's Dewey from Shelf. You asked me to tell you when "{{1}}" is available to borrow again, and now it is. You can request it at {{2}} on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05D9\u05E7\u05E9\u05EA\u05DD \u05E9\u05D0\u05D5\u05D3\u05D9\u05E2 \u05DC\u05DB\u05DD \u05DB\u05E9\u05D0\u05E4\u05E9\u05E8 \u05D9\u05D4\u05D9\u05D4 \u05E9\u05D5\u05D1 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{1}}", \u05D5\u05E2\u05DB\u05E9\u05D9\u05D5 \u05D0\u05E4\u05E9\u05E8. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{2}} \u05D1\u05D0\u05EA\u05E8.'
  },
  // Someone asked to be friends (functions/shared/friends.ts).
  friend_request: {
    version: 1,
    samples: ["Noa Levi", "request"],
    buttons: [["friend:accept:{{2}}", { en: "Accept", he: "\u05DC\u05D0\u05E9\u05E8" }], ["friend:decline:{{2}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} wants to be your friend on Shelf. If you accept, you'll see each other's books. Would you like to accept?",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05EA \u05D7\u05D1\u05E8\u05D5\u05EA \u05DE-{{1}}. \u05D0\u05DD \u05EA\u05D0\u05E9\u05E8\u05D5, \u05EA\u05D5\u05DB\u05DC\u05D5 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D6\u05D4 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D6\u05D4. \u05DC\u05D0\u05E9\u05E8?"
  },
  // The reading reminder someone asked for (sendReadingNudges).
  reading_nudge: {
    version: 1,
    samples: ["Piranesi"],
    buttons: [["reading:stop", { en: "Stop reminders", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05EA\u05D6\u05DB\u05D5\u05E8\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf with the reading reminder you asked for. Read "{{1}}" for 5 minutes, then tell me what page you get to.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05EA\u05D6\u05DB\u05D5\u05E8\u05EA \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD. \u05E7\u05E8\u05D0\u05D5 \u05D0\u05EA "{{1}}" \u05D1\u05DE\u05E9\u05DA 5 \u05D3\u05E7\u05D5\u05EA, \u05D5\u05D0\u05D6 \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05DC\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D4\u05D2\u05E2\u05EA\u05DD.'
  },
  // The weekly summary someone said yes to (sendReadingWeek).
  reading_week: {
    version: 1,
    samples: ["43", "3", "2"],
    buttons: [["week:stop", { en: "Stop weekly summary", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05E1\u05D9\u05DB\u05D5\u05DD \u05E9\u05D1\u05D5\u05E2\u05D9" }]],
    en: "Hi, it's Dewey from Shelf with the weekly reading summary you asked for. Pages read in the last 7 days: {{1}}. Days with reading: {{2}}. Books: {{3}}. To add to it, text me the page you're on.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05E1\u05D9\u05DB\u05D5\u05DD \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05E9\u05D1\u05D5\u05E2\u05D9 \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD. \u05E2\u05DE\u05D5\u05D3\u05D9\u05DD \u05E9\u05E7\u05E8\u05D0\u05EA\u05DD \u05D1-7 \u05D4\u05D9\u05DE\u05D9\u05DD \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD: {{1}}. \u05D9\u05DE\u05D9\u05DD \u05E2\u05DD \u05E7\u05E8\u05D9\u05D0\u05D4: {{2}}. \u05E1\u05E4\u05E8\u05D9\u05DD: {{3}}. \u05DB\u05D3\u05D9 \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3, \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D1\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D0\u05EA\u05DD."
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
    version: 2,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:approve:{{3}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }],
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "\u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]
    ],
    // Kept as plain as borrow_request: Meta filed version 1, which explained deposits, as marketing.
    en: `Hi, it's Dewey from Shelf. {{1}} asked to borrow your book "{{2}}". You aren't friends on Shelf. Would you like to approve, ask for a deposit, or decline?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05D0\u05EA\u05DD \u05DC\u05D0 \u05D7\u05D1\u05E8\u05D9\u05DD \u05D1-Shelf. \u05DC\u05D0\u05E9\u05E8, \u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA?'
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
    buttons: [["lend:handover:{{3}}", { en: "I handed it over", he: "\u05DE\u05E1\u05E8\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8", ar: "\u0633\u0644\u0651\u0645\u062A \u0627\u0644\u0643\u062A\u0627\u0628", es: "Ya lo entregu\xE9", fr: "Je l'ai remis", de: "Buch \xFCbergeben", hi: "\u0915\u093F\u0924\u093E\u092C \u0926\u0947 \u0926\u0940", pt: "J\xE1 entreguei", zh: "\u4E66\u5DF2\u4EA4\u7ED9\u5BF9\u65B9" }]],
    en: `\u2713 I told {{1}} it's a yes. Once you've given them "{{2}}", tap below and I'll mark it as lent.`,
    he: '\u2713 \u05D4\u05D5\u05D3\u05E2\u05EA\u05D9 \u05DC-{{1}} \u05E9\u05D0\u05D9\u05E9\u05E8\u05EA\u05DD. \u05D0\u05D7\u05E8\u05D9 \u05E9\u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D9\u05D9\u05DE\u05E1\u05E8, \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05D5\u05D0\u05E1\u05DE\u05DF \u05D0\u05D5\u05EA\u05D5 \u05DB\u05DE\u05D5\u05E9\u05D0\u05DC.',
    ar: '\u2713 \u0623\u062E\u0628\u0631\u062A {{1}} \u0623\u0646\u0643 \u0648\u0627\u0641\u0642\u062A. \u0628\u0639\u062F \u062A\u0633\u0644\u064A\u0645 "{{2}}"\u060C \u0627\u0636\u063A\u0637 \u0623\u062F\u0646\u0627\u0647 \u0648\u0633\u0623\u0633\u062C\u0651\u0644\u0647 \u0643\u0645\u064F\u0639\u0627\u0631.',
    es: '\u2713 Le dije a {{1}} que s\xED. Cuando le entregues "{{2}}", toca abajo y lo marcar\xE9 como prestado.',
    fr: "\u2713 J'ai dit oui \xE0 {{1}}. Une fois \xAB {{2}} \xBB remis, touchez ci-dessous et je le marquerai comme pr\xEAt\xE9.",
    de: "\u2713 Ich habe {{1}} gesagt, dass du einverstanden bist. Sobald du \u201E{{2}}\u201C \xFCbergeben hast, tipp unten, und ich markiere es als verliehen.",
    hi: '\u2713 \u092E\u0948\u0902\u0928\u0947 {{1}} \u0915\u094B \u0939\u093E\u0901 \u0915\u0939 \u0926\u0940\u0964 "{{2}}" \u0926\u0947\u0928\u0947 \u0915\u0947 \u092C\u093E\u0926 \u0928\u0940\u091A\u0947 \u091F\u0948\u092A \u0915\u0930\u0947\u0902 \u0914\u0930 \u092E\u0948\u0902 \u0907\u0938\u0947 \u0909\u0927\u093E\u0930 \u0926\u0940 \u0939\u0941\u0908 \u0926\u0930\u094D\u091C \u0915\u0930 \u0926\u0942\u0901\u0917\u093E\u0964',
    pt: '\u2713 Eu disse a {{1}} que sim. Depois de entregar "{{2}}", toque abaixo e eu marco como emprestado.',
    zh: "\u2713 \u6211\u5DF2\u544A\u8BC9 {{1}} \u4F60\u540C\u610F\u4E86\u3002\u628A\u300A{{2}}\u300B\u4EA4\u7ED9\u5BF9\u65B9\u540E\uFF0C\u70B9\u4E0B\u9762\u7684\u6309\u94AE\uFF0C\u6211\u4F1A\u6807\u8BB0\u4E3A\u5DF2\u501F\u51FA\u3002"
  },
  // Dewey's first message: what Shelf is, and two choices (server/agent/conversation.js).
  welcome: {
    version: 2,
    sessionOnly: true,
    samples: [],
    buttons: [["dewey:find", { en: "Find a book", he: "\u05DC\u05DE\u05E6\u05D5\u05D0 \u05E1\u05E4\u05E8", ar: "\u0627\u0644\u0628\u062D\u062B \u0639\u0646 \u0643\u062A\u0627\u0628", es: "Buscar un libro", fr: "Chercher un livre", de: "Buch suchen", hi: "\u0915\u093F\u0924\u093E\u092C \u0916\u094B\u091C\u0947\u0902", pt: "Buscar um livro", zh: "\u627E\u4E00\u672C\u4E66" }], ["dewey:lend", { en: "Lend my books", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD", ar: "\u0625\u0639\u0627\u0631\u0629 \u0643\u062A\u0628\u064A", es: "Prestar mis libros", fr: "Pr\xEAter mes livres", de: "B\xFCcher verleihen", hi: "\u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0909\u0927\u093E\u0930 \u0926\u0947\u0902", pt: "Emprestar livros", zh: "\u501F\u51FA\u6211\u7684\u4E66" }]],
    en: "Hi, I'm Dewey \u{1F913}, Shelf's librarian. I remember your page in every book, and help friends and groups borrow each other's books. What book are you reading? Send me a photo of it and tell me what page you're on.",
    he: "\u05D4\u05D9\u05D9, \u05D0\u05E0\u05D9 \u05D3\u05D9\u05D5\u05D0\u05D9 \u{1F913}, \u05D4\u05E1\u05E4\u05E8\u05DF \u05E9\u05DC Shelf. \u05D0\u05E0\u05D9 \u05D6\u05D5\u05DB\u05E8 \u05D1\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D0\u05EA\u05DD \u05D1\u05DB\u05DC \u05E1\u05E4\u05E8, \u05D5\u05E2\u05D5\u05D6\u05E8 \u05DC\u05D7\u05D1\u05E8\u05D9\u05DD \u05D5\u05DC\u05E7\u05D1\u05D5\u05E6\u05D5\u05EA \u05DC\u05E9\u05D0\u05D5\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D6\u05D4 \u05DE\u05D6\u05D4. \u05D0\u05D9\u05D6\u05D4 \u05E1\u05E4\u05E8 \u05D0\u05EA\u05DD \u05E7\u05D5\u05E8\u05D0\u05D9\u05DD? \u05E9\u05DC\u05D7\u05D5 \u05DC\u05D9 \u05EA\u05DE\u05D5\u05E0\u05D4 \u05E9\u05DC\u05D5 \u05D5\u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D1\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D0\u05EA\u05DD.",
    ar: "\u0645\u0631\u062D\u0628\u064B\u0627\u060C \u0623\u0646\u0627 \u062F\u064A\u0648\u064A \u{1F913}\u060C \u0623\u0645\u064A\u0646 \u0645\u0643\u062A\u0628\u0629 Shelf. \u0623\u062A\u0630\u0643\u0631 \u0635\u0641\u062D\u062A\u0643 \u0641\u064A \u0643\u0644 \u0643\u062A\u0627\u0628\u060C \u0648\u0623\u0633\u0627\u0639\u062F \u0627\u0644\u0623\u0635\u062F\u0642\u0627\u0621 \u0648\u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0627\u062A \u0639\u0644\u0649 \u0627\u0633\u062A\u0639\u0627\u0631\u0629 \u0627\u0644\u0643\u062A\u0628 \u0628\u0639\u0636\u0647\u0645 \u0645\u0646 \u0628\u0639\u0636. \u0645\u0627 \u0627\u0644\u0643\u062A\u0627\u0628 \u0627\u0644\u0630\u064A \u062A\u0642\u0631\u0624\u0647\u061F \u0623\u0631\u0633\u0644 \u0644\u064A \u0635\u0648\u0631\u0629 \u0644\u0647 \u0648\u0623\u062E\u0628\u0631\u0646\u064A \u0641\u064A \u0623\u064A \u0635\u0641\u062D\u0629 \u0623\u0646\u062A.",
    es: "Hola, soy Dewey \u{1F913}, el bibliotecario de Shelf. Recuerdo en qu\xE9 p\xE1gina vas de cada libro y ayudo a amigos y grupos a prestarse libros. \xBFQu\xE9 libro est\xE1s leyendo? M\xE1ndame una foto y dime en qu\xE9 p\xE1gina vas.",
    fr: "Bonjour, je suis Dewey \u{1F913}, le biblioth\xE9caire de Shelf. Je retiens votre page dans chaque livre et j'aide amis et groupes \xE0 se pr\xEAter leurs livres. Quel livre lisez-vous ? Envoyez-m'en une photo et dites-moi \xE0 quelle page vous \xEAtes.",
    de: "Hallo, ich bin Dewey \u{1F913}, der Bibliothekar von Shelf. Ich merke mir deine Seite in jedem Buch und helfe Freunden und Gruppen, sich gegenseitig B\xFCcher zu leihen. Welches Buch liest du gerade? Schick mir ein Foto davon und sag mir, auf welcher Seite du bist.",
    hi: "\u0928\u092E\u0938\u094D\u0924\u0947, \u092E\u0948\u0902 \u0921\u094D\u092F\u0942\u0908 \u{1F913} \u0939\u0942\u0901, Shelf \u0915\u093E \u0932\u093E\u0907\u092C\u094D\u0930\u0947\u0930\u093F\u092F\u0928\u0964 \u092E\u0948\u0902 \u092F\u093E\u0926 \u0930\u0916\u0924\u093E \u0939\u0942\u0901 \u0915\u093F \u0906\u092A \u0939\u0930 \u0915\u093F\u0924\u093E\u092C \u092E\u0947\u0902 \u0915\u093F\u0938 \u092A\u0947\u091C \u092A\u0930 \u0939\u0948\u0902, \u0914\u0930 \u0926\u094B\u0938\u094D\u0924\u094B\u0902 \u0935 \u0938\u092E\u0942\u0939\u094B\u0902 \u0915\u094B \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0909\u0927\u093E\u0930 \u0932\u0947\u0928\u0947 \u092E\u0947\u0902 \u092E\u0926\u0926 \u0915\u0930\u0924\u093E \u0939\u0942\u0901\u0964 \u0906\u092A \u0915\u094C\u0928 \u0938\u0940 \u0915\u093F\u0924\u093E\u092C \u092A\u0922\u093C \u0930\u0939\u0947 \u0939\u0948\u0902? \u092E\u0941\u091D\u0947 \u0909\u0938\u0915\u0940 \u092B\u093C\u094B\u091F\u094B \u092D\u0947\u091C\u093F\u090F \u0914\u0930 \u092C\u0924\u093E\u0907\u090F \u0915\u093F \u0906\u092A \u0915\u093F\u0938 \u092A\u0947\u091C \u092A\u0930 \u0939\u0948\u0902\u0964",
    pt: "Oi, eu sou o Dewey \u{1F913}, o bibliotec\xE1rio do Shelf. Eu lembro em que p\xE1gina voc\xEA est\xE1 em cada livro e ajudo amigos e grupos a emprestar livros uns aos outros. Que livro voc\xEA est\xE1 lendo? Me mande uma foto dele e diga em que p\xE1gina est\xE1.",
    zh: "\u4F60\u597D\uFF0C\u6211\u662F Dewey \u{1F913}\uFF0CShelf \u7684\u56FE\u4E66\u7BA1\u7406\u5458\u3002\u6211\u4F1A\u8BB0\u4F4F\u4F60\u6BCF\u672C\u4E66\u8BFB\u5230\u7B2C\u51E0\u9875\uFF0C\u4E5F\u5E2E\u670B\u53CB\u548C\u7FA4\u7EC4\u4E92\u76F8\u501F\u4E66\u3002\u4F60\u5728\u8BFB\u4EC0\u4E48\u4E66\uFF1F\u62CD\u5F20\u7167\u7247\u53D1\u7ED9\u6211\uFF0C\u518D\u544A\u8BC9\u6211\u8BFB\u5230\u7B2C\u51E0\u9875\u3002"
  }
};
const NOTICE_VERSION = 1;
const NOTICE = {
  en: "I'll message you here about borrow requests and due dates. Text STOP to turn that off.\n\nI keep our chats, with no time limit, so the Shelf team can improve me. They're deleted if you ask us or delete your account. More: {page}",
  he: '\u05D0\u05DB\u05EA\u05D5\u05D1 \u05DC\u05DB\u05DD \u05DB\u05D0\u05DF \u05DB\u05E9\u05DE\u05D1\u05E7\u05E9\u05D9\u05DD \u05DE\u05DB\u05DD \u05E1\u05E4\u05E8 \u05D5\u05DB\u05E9\u05E6\u05E8\u05D9\u05DA \u05DC\u05D4\u05D7\u05D6\u05D9\u05E8. \u05DB\u05D3\u05D9 \u05DC\u05D4\u05E4\u05E1\u05D9\u05E7, \u05DB\u05EA\u05D1\u05D5 "\u05E2\u05E6\u05D5\u05E8".\n\n\u05D0\u05E0\u05D9 \u05E9\u05D5\u05DE\u05E8 \u05D0\u05EA \u05D4\u05E9\u05D9\u05D7\u05D5\u05EA \u05E9\u05DC\u05E0\u05D5 \u05DC\u05DC\u05D0 \u05D4\u05D2\u05D1\u05DC\u05EA \u05D6\u05DE\u05DF, \u05DB\u05D3\u05D9 \u05E9\u05E6\u05D5\u05D5\u05EA Shelf \u05D9\u05D5\u05DB\u05DC \u05DC\u05E9\u05E4\u05E8 \u05D0\u05D5\u05EA\u05D9. \u05D4\u05DF \u05D9\u05D9\u05DE\u05D7\u05E7\u05D5 \u05D0\u05DD \u05EA\u05D1\u05E7\u05E9\u05D5 \u05DE\u05D0\u05D9\u05EA\u05E0\u05D5 \u05D0\u05D5 \u05EA\u05DE\u05D7\u05E7\u05D5 \u05D0\u05EA \u05D4\u05D7\u05E9\u05D1\u05D5\u05DF. \u05E2\u05D5\u05D3 \u05E2\u05DC \u05D6\u05D4: {page}',
  ar: '\u0633\u0623\u0631\u0627\u0633\u0644\u0643 \u0647\u0646\u0627 \u0628\u0634\u0623\u0646 \u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0627\u0633\u062A\u0639\u0627\u0631\u0629 \u0648\u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0625\u0631\u062C\u0627\u0639. \u0627\u0643\u062A\u0628 "\u062A\u0648\u0642\u0641" \u0644\u0625\u064A\u0642\u0627\u0641 \u0630\u0644\u0643.\n\n\u0623\u062D\u062A\u0641\u0638 \u0628\u0645\u062D\u0627\u062F\u062B\u0627\u062A\u0646\u0627 \u062F\u0648\u0646 \u062D\u062F \u0632\u0645\u0646\u064A \u0643\u064A \u064A\u062A\u0645\u0643\u0646 \u0641\u0631\u064A\u0642 Shelf \u0645\u0646 \u062A\u062D\u0633\u064A\u0646\u064A. \u062A\u064F\u062D\u0630\u0641 \u0625\u0630\u0627 \u0637\u0644\u0628\u062A \u0645\u0646\u0627 \u0630\u0644\u0643 \u0623\u0648 \u062D\u0630\u0641\u062A \u062D\u0633\u0627\u0628\u0643. \u0627\u0644\u0645\u0632\u064A\u062F: {page}',
  es: "Te escribir\xE9 por aqu\xED sobre solicitudes de pr\xE9stamo y fechas de devoluci\xF3n. Escribe STOP para desactivarlo.\n\nGuardo nuestras conversaciones sin l\xEDmite de tiempo para que el equipo de Shelf pueda mejorarme. Se borran si nos lo pides o eliminas tu cuenta. M\xE1s informaci\xF3n: {page}",
  fr: "Je vous \xE9crirai ici pour les demandes d'emprunt et les dates de retour. \xC9crivez STOP pour d\xE9sactiver ces messages.\n\nJe garde nos conversations sans limite de dur\xE9e pour que l'\xE9quipe de Shelf puisse m'am\xE9liorer. Elles sont supprim\xE9es si vous nous le demandez ou supprimez votre compte. En savoir plus : {page}",
  de: "Ich schreibe dir hier, wenn es um Leihanfragen und R\xFCckgabetermine geht. Schreib STOP, um das auszuschalten.\n\nIch speichere unsere Chats ohne zeitliche Begrenzung, damit das Shelf-Team mich verbessern kann. Sie werden gel\xF6scht, wenn du uns darum bittest oder dein Konto l\xF6schst. Mehr dazu: {page}",
  hi: "\u0909\u0927\u093E\u0930 \u0915\u0947 \u0905\u0928\u0941\u0930\u094B\u0927\u094B\u0902 \u0914\u0930 \u0932\u094C\u091F\u093E\u0928\u0947 \u0915\u0940 \u0924\u093E\u0930\u0940\u0916\u093C\u094B\u0902 \u0915\u0947 \u092C\u093E\u0930\u0947 \u092E\u0947\u0902 \u092E\u0948\u0902 \u0906\u092A\u0915\u094B \u092F\u0939\u093E\u0901 \u0932\u093F\u0916\u0942\u0901\u0917\u093E\u0964 \u0907\u0938\u0947 \u092C\u0902\u0926 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F STOP \u0932\u093F\u0916\u0947\u0902\u0964\n\n\u092E\u0948\u0902 \u0939\u092E\u093E\u0930\u0940 \u092C\u093E\u0924\u091A\u0940\u0924 \u092C\u093F\u0928\u093E \u0915\u093F\u0938\u0940 \u0938\u092E\u092F-\u0938\u0940\u092E\u093E \u0915\u0947 \u0930\u0916\u0924\u093E \u0939\u0942\u0901, \u0924\u093E\u0915\u093F Shelf \u0915\u0940 \u091F\u0940\u092E \u092E\u0941\u091D\u0947 \u092C\u0947\u0939\u0924\u0930 \u092C\u0928\u093E \u0938\u0915\u0947\u0964 \u0905\u0917\u0930 \u0906\u092A \u0939\u092E\u0938\u0947 \u0915\u0939\u0924\u0947 \u0939\u0948\u0902 \u092F\u093E \u0905\u092A\u0928\u093E \u0916\u093E\u0924\u093E \u092E\u093F\u091F\u093E\u0924\u0947 \u0939\u0948\u0902, \u0924\u094B \u0907\u0938\u0947 \u092E\u093F\u091F\u093E \u0926\u093F\u092F\u093E \u091C\u093E\u0924\u093E \u0939\u0948\u0964 \u0914\u0930 \u091C\u093E\u0928\u0947\u0902: {page}",
  pt: "Vou escrever aqui sobre pedidos de empr\xE9stimo e datas de devolu\xE7\xE3o. Escreva STOP para desativar.\n\nGuardo nossas conversas sem limite de tempo para que a equipe do Shelf possa me melhorar. Elas s\xE3o apagadas se voc\xEA nos pedir ou excluir sua conta. Saiba mais: {page}",
  zh: "\u6709\u4EBA\u5411\u4F60\u501F\u4E66\u6216\u4E66\u8BE5\u8FD8\u65F6\uFF0C\u6211\u4F1A\u5728\u8FD9\u91CC\u544A\u8BC9\u4F60\u3002\u53D1 STOP \u5C31\u80FD\u5173\u95ED\u3002\n\n\u6211\u4F1A\u65E0\u9650\u671F\u4FDD\u5B58\u6211\u4EEC\u7684\u804A\u5929\uFF0C\u4EE5\u4FBF Shelf \u56E2\u961F\u6539\u8FDB\u6211\u3002\u5982\u679C\u4F60\u5411\u6211\u4EEC\u63D0\u51FA\u8981\u6C42\u6216\u5220\u9664\u8D26\u53F7\uFF0C\u8FD9\u4E9B\u804A\u5929\u4F1A\u88AB\u5220\u9664\u3002\u4E86\u89E3\u66F4\u591A\uFF1A{page}"
};
TEMPLATES.welcome_notice = {
  ...TEMPLATES.welcome,
  version: `${TEMPLATES.welcome.version}_${NOTICE_VERSION}`,
  ...Object.fromEntries(Object.entries(NOTICE).map(([lang, text]) => [lang, `${TEMPLATES.welcome[lang]}

${text}`]))
};
const LANGS = ["en", "he"];
const META_LANG = { pt: "pt_BR", zh: "zh_CN" };
const templateName = (kind, lang) => `shelf_${kind}_${lang}_v${TEMPLATES[kind].version}`;
function templateContent(kind, lang) {
  const d = TEMPLATES[kind];
  const page = (Deno.env.get("APP_URL") || "https://shelf.is").replace(/^https?:\/\//, "") + "/privacy";
  const body = d[lang].replace("{page}", page);
  return {
    friendly_name: templateName(kind, lang),
    language: META_LANG[lang] || lang,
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
