const TEMPLATES = {
  borrow_request: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }], ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} asked to borrow your book "{{2}}". Would you like to lend it?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05DC\u05D0\u05E9\u05E8 \u05D0\u05EA \u05D4\u05D4\u05E9\u05D0\u05DC\u05D4?'
  },
  // Requests not answered after a few days (sendRequestReminders): one, with buttons, or several.
  request_reminder: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }], ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} is still waiting for your answer about borrowing your book "{{2}}". Would you like to approve or decline?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC {{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05DE\u05EA\u05D9\u05E0\u05D4 \u05DC\u05EA\u05E9\u05D5\u05D1\u05D4. \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA?'
  },
  requests_reminder: {
    version: 1,
    samples: ['"Piranesi" (Noa Levi), "Dune" (Sam Cohen) and 1 more', "https://shelf.is/dashboard?tab=lending"],
    en: "Hi, it's Dewey from Shelf. Requests to borrow your books are still waiting for your answer: {{1}}. You can approve or decline them at {{2}} on Shelf.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05E7\u05E9\u05D5\u05EA \u05DC\u05E9\u05D0\u05D5\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC\u05DB\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA \u05DC\u05EA\u05E9\u05D5\u05D1\u05D4: {{1}}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA \u05D0\u05D5\u05EA\u05DF \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{2}} \u05D1\u05D0\u05EA\u05E8."
  },
  // The day before an unanswered request ends, and then the borrower hears it did (unansweredNotices.ts).
  request_last_call: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:approve:{{3}}", { en: "Approve", he: "\u05DC\u05D0\u05E9\u05E8" }], ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} asked to borrow your book "{{2}}" and is still waiting for your answer. If I don't hear from you by tomorrow, the request will be cancelled. Would you like to approve or decline?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC {{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05DE\u05EA\u05D9\u05E0\u05D4 \u05DC\u05EA\u05E9\u05D5\u05D1\u05D4. \u05D0\u05DD \u05DC\u05D0 \u05D0\u05E9\u05DE\u05E2 \u05DE\u05DB\u05DD \u05E2\u05D3 \u05DE\u05D7\u05E8, \u05D4\u05D1\u05E7\u05E9\u05D4 \u05EA\u05D1\u05D5\u05D8\u05DC. \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA?'
  },
  requests_last_call: {
    version: 1,
    samples: ['"Piranesi" (Noa Levi), "Dune" (Sam Cohen) and 1 more', "https://shelf.is/dashboard?tab=lending"],
    en: "Hi, it's Dewey from Shelf. Requests to borrow your books are still waiting for your answer: {{1}}. If I don't hear from you by tomorrow, they will be cancelled. You can approve or decline them at {{2}} on Shelf.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05E7\u05E9\u05D5\u05EA \u05DC\u05E9\u05D0\u05D5\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC\u05DB\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05DE\u05EA\u05D9\u05E0\u05D5\u05EA \u05DC\u05EA\u05E9\u05D5\u05D1\u05D4: {{1}}. \u05D0\u05DD \u05DC\u05D0 \u05D0\u05E9\u05DE\u05E2 \u05DE\u05DB\u05DD \u05E2\u05D3 \u05DE\u05D7\u05E8, \u05D4\u05DF \u05D9\u05D1\u05D5\u05D8\u05DC\u05D5. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA \u05D0\u05D5\u05EA\u05DF \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{2}} \u05D1\u05D0\u05EA\u05E8."
  },
  request_unanswered: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. I didn't get an answer from {{1}} about your request to borrow "{{2}}", so the request was cancelled. If you still need the book, you can request it again.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05D0 \u05E7\u05D9\u05D1\u05DC\u05EA\u05D9 \u05EA\u05E9\u05D5\u05D1\u05D4 \u05DE-{{1}} \u05DC\u05D2\u05D1\u05D9 \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}", \u05D5\u05DC\u05DB\u05DF \u05D4\u05D1\u05E7\u05E9\u05D4 \u05D1\u05D5\u05D8\u05DC\u05D4. \u05D0\u05DD \u05D0\u05EA\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05E6\u05E8\u05D9\u05DB\u05D9\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05E9\u05D5\u05D1.'
  },
  requests_unanswered: {
    version: 1,
    samples: ['"Piranesi" (Noa Levi), "Dune" (Sam Cohen) and 1 more'],
    en: "Hi, it's Dewey from Shelf. I didn't get an answer about these requests to borrow books: {{1}}. They were cancelled. If you still need the books, you can request them again.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05D0 \u05E7\u05D9\u05D1\u05DC\u05EA\u05D9 \u05EA\u05E9\u05D5\u05D1\u05D4 \u05DC\u05D2\u05D1\u05D9 \u05D4\u05D1\u05E7\u05E9\u05D5\u05EA \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD: {{1}}. \u05D4\u05D1\u05E7\u05E9\u05D5\u05EA \u05D1\u05D5\u05D8\u05DC\u05D5. \u05D0\u05DD \u05D0\u05EA\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05E6\u05E8\u05D9\u05DB\u05D9\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05E9\u05D5\u05D1."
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
  // The borrower took their request back (cancelBorrowRequest); the second when the lender had
  // already said where the book is waiting.
  request_cancelled: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} no longer needs your book "{{2}}", so their borrow request is closed.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D1\u05D5\u05D8\u05DC\u05D4, \u05D5\u05D4\u05E1\u05E4\u05E8 \u05E0\u05E9\u05D0\u05E8 \u05D0\u05E6\u05DC\u05DB\u05DD.'
  },
  pickup_cancelled: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} no longer needs your book "{{2}}", so their borrow request is closed. If you already left it out for them, you can take it back.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05DB\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D1\u05D5\u05D8\u05DC\u05D4. \u05D0\u05DD \u05DB\u05D1\u05E8 \u05D4\u05E9\u05D0\u05E8\u05EA\u05DD \u05D0\u05D5\u05EA\u05D5 \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E7\u05D7\u05EA \u05D0\u05D5\u05EA\u05D5 \u05D1\u05D7\u05D6\u05E8\u05D4.'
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
  // The same, left at a street bookcase (streetWishes.ts).
  street_wish: {
    version: 1,
    samples: ["Piranesi", "Meir Garden, Tel Aviv", "https://shelf.is/bookcases/n123"],
    en: `Hi, it's Dewey from Shelf. You asked me to look out for "{{1}}", and someone just left a copy at a street bookcase: {{2}}. You can see where that is at {{3}} on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05D9\u05E7\u05E9\u05EA\u05DD \u05E9\u05D0\u05D7\u05E4\u05E9 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DB\u05DD \u05D0\u05EA "{{1}}", \u05D5\u05DE\u05D9\u05E9\u05D4\u05D5 \u05D4\u05E9\u05D0\u05D9\u05E8 \u05E2\u05DB\u05E9\u05D9\u05D5 \u05E2\u05D5\u05EA\u05E7 \u05D1\u05E1\u05E4\u05E8\u05D9\u05D9\u05EA \u05E8\u05D7\u05D5\u05D1: {{2}}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D9\u05E4\u05D4 \u05D6\u05D4 \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{3}} \u05D1\u05D0\u05EA\u05E8.'
  },
  // Someone who scanned the sticker in a book they were holding (functions/shared/homeStickers.ts).
  lent_in_hand: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} said yes, so "{{2}}" is marked as lent to you. When you bring it back, you can scan the sticker again.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D4\u05E9\u05D0\u05DC\u05D4 \u05D0\u05D5\u05E9\u05E8\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D5\u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05E8\u05E9\u05D5\u05DD \u05E2\u05DB\u05E9\u05D9\u05D5 \u05D0\u05E6\u05DC\u05DB\u05DD. \u05DB\u05E9\u05EA\u05D7\u05D6\u05D9\u05E8\u05D5 \u05D0\u05D5\u05EA\u05D5, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E1\u05E8\u05D5\u05E7 \u05E9\u05D5\u05D1 \u05D0\u05EA \u05D4\u05DE\u05D3\u05D1\u05E7\u05D4.'
  },
  // Someone scanned the sticker in a book that isn't theirs.
  book_on_shelf: {
    version: 1,
    samples: ["Piranesi", "find"],
    buttons: [["found:free:{{2}}", { en: "Yes, it's free", he: "\u05DB\u05DF, \u05D4\u05D5\u05D0 \u05D7\u05D5\u05E4\u05E9\u05D9" }], ["found:keep:{{2}}", { en: "No, I want it back", he: "\u05DC\u05D0, \u05D0\u05E0\u05D9 \u05E8\u05D5\u05E6\u05D4 \u05D0\u05D5\u05EA\u05D5" }]],
    en: `Hi, it's Dewey from Shelf. Someone scanned the sticker in your book "{{1}}" and says it was on a public bookshelf. Did you give it away?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DE\u05D9\u05E9\u05D4\u05D5 \u05E1\u05E8\u05E7 \u05D0\u05EA \u05D4\u05DE\u05D3\u05D1\u05E7\u05D4 \u05D1\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{1}}" \u05D5\u05DB\u05EA\u05D1 \u05E9\u05D4\u05D5\u05D0 \u05D4\u05D9\u05D4 \u05D1\u05E1\u05E4\u05E8\u05D9\u05D9\u05EA \u05E8\u05D7\u05D5\u05D1. \u05DE\u05E1\u05E8\u05EA\u05DD \u05D0\u05D5\u05EA\u05D5?'
  },
  book_found: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/b/2345678"],
    en: `Hi, it's Dewey from Shelf. Someone found your book "{{1}}" and left you a message. You can read it at {{2}} on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DE\u05D9\u05E9\u05D4\u05D5 \u05DE\u05E6\u05D0 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{1}}" \u05D5\u05D4\u05E9\u05D0\u05D9\u05E8 \u05DC\u05DB\u05DD \u05D4\u05D5\u05D3\u05E2\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E7\u05E8\u05D5\u05D0 \u05D0\u05D5\u05EA\u05D4 \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{2}} \u05D1\u05D0\u05EA\u05E8.'
  },
  book_back: {
    version: 1,
    samples: ["Piranesi", "https://shelf.is/book/123"],
    en: `Hi, it's Dewey from Shelf. You asked me to tell you when "{{1}}" is available to borrow again, and now it is. You can request it at {{2}} on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05D9\u05E7\u05E9\u05EA\u05DD \u05E9\u05D0\u05D5\u05D3\u05D9\u05E2 \u05DC\u05DB\u05DD \u05DB\u05E9\u05D0\u05E4\u05E9\u05E8 \u05D9\u05D4\u05D9\u05D4 \u05E9\u05D5\u05D1 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{1}}", \u05D5\u05E2\u05DB\u05E9\u05D9\u05D5 \u05D0\u05E4\u05E9\u05E8. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05DB\u05EA\u05D5\u05D1\u05EA {{2}} \u05D1\u05D0\u05EA\u05E8.'
  },
  // Someone asked to be friends (functions/shared/friends.ts).
  friend_request: {
    // Plain on purpose: Meta filed version 1 ("wants to be your friend") as marketing.
    version: 2,
    samples: ["Noa Levi", "request"],
    buttons: [["friend:accept:{{2}}", { en: "Accept", he: "\u05DC\u05D0\u05E9\u05E8" }], ["friend:decline:{{2}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: "Hi, it's Dewey from Shelf. You have a friend request from {{1}} waiting for your answer. Friends can see each other's books. Would you like to accept or decline?",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05E7\u05E9\u05EA \u05D7\u05D1\u05E8\u05D5\u05EA \u05DE-{{1}} \u05DE\u05DE\u05EA\u05D9\u05E0\u05D4 \u05DC\u05EA\u05E9\u05D5\u05D1\u05D4 \u05E9\u05DC\u05DB\u05DD. \u05D7\u05D1\u05E8\u05D9\u05DD \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E8\u05D0\u05D5\u05EA \u05D6\u05D4 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D6\u05D4. \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA?"
  },
  // A group's admin invited a friend who is on Shelf (tellInvited in functions/shared/groups.ts).
  group_invite: {
    version: 1,
    samples: ["Noa Levi", "Tuesday Book Club", "invitation"],
    buttons: [["group:accept:{{3}}", { en: "Accept", he: "\u05DC\u05D0\u05E9\u05E8" }], ["group:decline:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. You have an invitation from {{1}} to the group "{{2}}", waiting for your answer. People in a group can see each other's books. Would you like to accept or decline?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D6\u05DE\u05E0\u05D4 \u05DE-{{1}} \u05DC\u05E7\u05D1\u05D5\u05E6\u05D4 "{{2}}" \u05DE\u05DE\u05EA\u05D9\u05E0\u05D4 \u05DC\u05EA\u05E9\u05D5\u05D1\u05D4 \u05E9\u05DC\u05DB\u05DD. \u05D7\u05D1\u05E8\u05D9 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E8\u05D0\u05D5\u05EA \u05D6\u05D4 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D6\u05D4. \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA?'
  },
  // Someone wants to share one shelf with them (sharing.ts). It says what a yes shows to whom.
  shelf_invite: {
    version: 1,
    samples: ["Dana Levi", "invitation"],
    buttons: [["shelf:accept:{{2}}", { en: "Share a shelf", he: "\u05DE\u05D3\u05E3 \u05DE\u05E9\u05D5\u05EA\u05E3" }], ["shelf:decline:{{2}}", { en: "No, thanks", he: "\u05DC\u05D0, \u05EA\u05D5\u05D3\u05D4" }]],
    en: "Hi, it's Dewey from Shelf. {{1}} would like the two of you to share one shelf. You'd both see all your books, and either of you could add, lend and remove them. Friends and groups of either of you would see the books of both, with your names and area. You can stop at any time and keep the books you added. Would you like to?",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05E9\u05D9\u05D4\u05D9\u05D4 \u05DC\u05E9\u05E0\u05D9\u05DB\u05DD \u05DE\u05D3\u05E3 \u05D0\u05D7\u05D3 \u05DE\u05E9\u05D5\u05EA\u05E3. \u05E9\u05E0\u05D9\u05DB\u05DD \u05EA\u05E8\u05D0\u05D5 \u05D0\u05EA \u05DB\u05DC \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD, \u05D5\u05DB\u05DC \u05D0\u05D7\u05D3 \u05DE\u05DB\u05DD \u05D9\u05D5\u05DB\u05DC \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3, \u05DC\u05D4\u05E9\u05D0\u05D9\u05DC \u05D5\u05DC\u05D4\u05E1\u05D9\u05E8 \u05D0\u05D5\u05EA\u05DD. \u05D4\u05D7\u05D1\u05E8\u05D9\u05DD \u05D5\u05D4\u05E7\u05D1\u05D5\u05E6\u05D5\u05EA \u05E9\u05DC \u05DB\u05DC \u05D0\u05D7\u05D3 \u05DE\u05DB\u05DD \u05D9\u05E8\u05D0\u05D5 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05E9\u05E0\u05D9\u05DB\u05DD, \u05E2\u05DD \u05D4\u05E9\u05DE\u05D5\u05EA \u05D5\u05D4\u05D0\u05D6\u05D5\u05E8 \u05E9\u05DC\u05DB\u05DD. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05D1\u05DB\u05DC \u05E8\u05D2\u05E2, \u05D5\u05DB\u05DC \u05D0\u05D7\u05D3 \u05E9\u05D5\u05DE\u05E8 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05D4\u05D5\u05E1\u05D9\u05E3. \u05DE\u05EA\u05D0\u05D9\u05DD \u05DC\u05DB\u05DD?"
  },
  shelf_joined: {
    version: 1,
    samples: ["Dana Levi"],
    en: "Hi, it's Dewey from Shelf. {{1}} said yes, so the two of you share one shelf now. Whatever either of you adds is on it.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05EA\u05E9\u05D5\u05D1\u05D4 \u05D7\u05D9\u05D5\u05D1\u05D9\u05EA \u05DE-{{1}}, \u05D5\u05DE\u05E2\u05DB\u05E9\u05D9\u05D5 \u05D9\u05E9 \u05DC\u05E9\u05E0\u05D9\u05DB\u05DD \u05DE\u05D3\u05E3 \u05D0\u05D7\u05D3 \u05DE\u05E9\u05D5\u05EA\u05E3. \u05DB\u05DC \u05E1\u05E4\u05E8 \u05E9\u05D0\u05D7\u05D3 \u05DE\u05DB\u05DD \u05DE\u05D5\u05E1\u05D9\u05E3 \u05E0\u05DE\u05E6\u05D0 \u05E2\u05DC\u05D9\u05D5."
  },
  shelf_ended: {
    version: 1,
    samples: ["Dana Levi"],
    en: "Hi, it's Dewey from Shelf. You and {{1}} no longer share one shelf. The books you added are still on yours.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05DE\u05D3\u05E3 \u05E9\u05DC\u05DB\u05DD \u05D5\u05E9\u05DC {{1}} \u05DB\u05D1\u05E8 \u05DC\u05D0 \u05DE\u05E9\u05D5\u05EA\u05E3. \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05D4\u05D5\u05E1\u05E4\u05EA\u05DD \u05E0\u05E9\u05D0\u05E8\u05D5 \u05E2\u05DC \u05D4\u05DE\u05D3\u05E3 \u05E9\u05DC\u05DB\u05DD."
  },
  // A friend who runs a group added them to it (tellAdded in functions/shared/groups.ts).
  group_added: {
    version: 1,
    samples: ["Noa Levi", "Tuesday Book Club", "membership"],
    buttons: [["group:leave:{{3}}", { en: "Leave the group", he: "\u05DC\u05E6\u05D0\u05EA \u05DE\u05D4\u05E7\u05D1\u05D5\u05E6\u05D4" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} added you to the group "{{2}}". People in a group can see each other's books. If you don't want to be in it, tap below to leave.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05E6\u05D5\u05E8\u05E4\u05EA\u05DD \u05DC\u05E7\u05D1\u05D5\u05E6\u05D4 "{{2}}" \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}. \u05D7\u05D1\u05E8\u05D9 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05DC\u05E8\u05D0\u05D5\u05EA \u05D6\u05D4 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D6\u05D4. \u05D0\u05DD \u05D0\u05EA\u05DD \u05DC\u05D0 \u05E8\u05D5\u05E6\u05D9\u05DD \u05DC\u05D4\u05D9\u05D5\u05EA \u05D1\u05D4, \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05DB\u05D3\u05D9 \u05DC\u05E6\u05D0\u05EA.'
  },
  // The same for someone who wrote in the last 24 hours. {{4}} is how many books there are and,
  // for people with none of their own, a request for 5 (server/agent/groupBooks.js).
  group_added_books: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Tuesday Book Club", "membership", "There are 42 books you can borrow."],
    buttons: [["group:leave:{{3}}", { en: "Leave the group", he: "\u05DC\u05E6\u05D0\u05EA \u05DE\u05D4\u05E7\u05D1\u05D5\u05E6\u05D4", ar: "\u0645\u063A\u0627\u062F\u0631\u0629 \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629", es: "Salir del grupo", fr: "Quitter le groupe", de: "Gruppe verlassen", hi: "\u0938\u092E\u0942\u0939 \u091B\u094B\u0921\u093C\u0947\u0902", pt: "Sair do grupo", zh: "\u9000\u51FA\u7FA4\u7EC4" }]],
    en: `{{1}} added you to the group "{{2}}", so you can see each other's books.

{{4}}

Don't want to be in it? Tap below to leave.`,
    he: '\u05E6\u05D5\u05E8\u05E4\u05EA\u05DD \u05DC\u05E7\u05D1\u05D5\u05E6\u05D4 "{{2}}" \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D5\u05E2\u05DB\u05E9\u05D9\u05D5 \u05DB\u05D5\u05DC\u05DD \u05E9\u05DD \u05E8\u05D5\u05D0\u05D9\u05DD \u05D6\u05D4 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D6\u05D4.\n\n{{4}}\n\n\u05DC\u05D0 \u05E8\u05D5\u05E6\u05D9\u05DD \u05DC\u05D4\u05D9\u05D5\u05EA \u05D1\u05D4? \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05DB\u05D3\u05D9 \u05DC\u05E6\u05D0\u05EA.',
    ar: '\u0623\u0636\u0627\u0641\u0643 {{1}} \u0625\u0644\u0649 \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629 "{{2}}"\u060C \u0648\u064A\u0645\u0643\u0646 \u0644\u0623\u0639\u0636\u0627\u0626\u0647\u0627 \u0631\u0624\u064A\u0629 \u0643\u062A\u0628 \u0628\u0639\u0636\u0647\u0645.\n\n{{4}}\n\n\u0644\u0627 \u062A\u0631\u064A\u062F \u0627\u0644\u0628\u0642\u0627\u0621 \u0641\u064A\u0647\u0627\u061F \u0627\u0636\u063A\u0637 \u0623\u062F\u0646\u0627\u0647 \u0644\u0644\u0645\u063A\u0627\u062F\u0631\u0629.',
    es: '{{1}} te agreg\xF3 al grupo "{{2}}", donde todos ven los libros de los dem\xE1s.\n\n{{4}}\n\n\xBFNo quieres estar? Toca abajo para salir.',
    fr: "{{1}} vous a ajout\xE9 au groupe \xAB {{2}} \xBB, o\xF9 chacun voit les livres des autres.\n\n{{4}}\n\nVous ne voulez pas en faire partie ? Touchez ci-dessous pour le quitter.",
    de: "{{1}} hat dich zur Gruppe \u201E{{2}}\u201C hinzugef\xFCgt. Dort sehen alle die B\xFCcher der anderen.\n\n{{4}}\n\nDu m\xF6chtest nicht dabei sein? Tipp unten, um sie zu verlassen.",
    hi: '{{1}} \u0928\u0947 \u0906\u092A\u0915\u094B \u0938\u092E\u0942\u0939 "{{2}}" \u092E\u0947\u0902 \u091C\u094B\u0921\u093C\u093E \u0939\u0948, \u091C\u0939\u093E\u0901 \u0938\u092C \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964\n\n{{4}}\n\n\u0907\u0938\u092E\u0947\u0902 \u0928\u0939\u0940\u0902 \u0930\u0939\u0928\u093E \u091A\u093E\u0939\u0924\u0947? \u091B\u094B\u0921\u093C\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0928\u0940\u091A\u0947 \u091F\u0948\u092A \u0915\u0930\u0947\u0902\u0964',
    pt: '{{1}} adicionou voc\xEA ao grupo "{{2}}", onde todos veem os livros uns dos outros.\n\n{{4}}\n\nN\xE3o quer participar? Toque abaixo para sair.',
    zh: "{{1}} \u628A\u4F60\u52A0\u5165\u4E86\u7FA4\u7EC4\u201C{{2}}\u201D\uFF0C\u6210\u5458\u53EF\u4EE5\u770B\u5230\u5F7C\u6B64\u7684\u4E66\u3002\n\n{{4}}\n\n\u4E0D\u60F3\u52A0\u5165\uFF1F\u70B9\u4E0B\u9762\u7684\u6309\u94AE\u9000\u51FA\u3002"
  },
  // Someone asks to join their group, for its admins (findGroups.ts). {{3}} is what they wrote.
  group_request: {
    version: 1,
    samples: ["Noa Levi", "Tuesday Book Club", "I live in Baka and know Sam from the group", "request"],
    long: [3],
    buttons: [["group:yes:{{4}}", { en: "Accept", he: "\u05DC\u05D0\u05E9\u05E8" }], ["group:no:{{4}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} is asking to join your group "{{2}}". They wrote: "{{3}}". People in a group see each other's names and books. Would you like to accept or decline?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05E7\u05E9\u05D4 \u05D7\u05D3\u05E9\u05D4 \u05DC\u05D4\u05E6\u05D8\u05E8\u05E3 \u05DC\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E9\u05DC\u05DB\u05DD "{{2}}", \u05DE-{{1}}. \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05E9\u05E6\u05D5\u05E8\u05E4\u05D4: "{{3}}". \u05D7\u05D1\u05E8\u05D9 \u05E7\u05D1\u05D5\u05E6\u05D4 \u05E8\u05D5\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05DE\u05D5\u05EA \u05D5\u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05E9\u05DC \u05D4\u05E9\u05E0\u05D9. \u05DC\u05D0\u05E9\u05E8 \u05D0\u05D5 \u05DC\u05D3\u05D7\u05D5\u05EA?'
  },
  // Told to a group's admins (sendGroupJoins). {{1}} is one name or several.
  group_joined: {
    version: 1,
    samples: ["Noa Levi and Sam Cohen", "Tuesday Book Club"],
    en: `Hi, it's Dewey from Shelf. {{1}} joined your group "{{2}}". You can see all its members on the group's page on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA \u05D7\u05D3\u05E9\u05D4 \u05DC\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E9\u05DC\u05DB\u05DD "{{2}}": {{1}}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05DB\u05DC \u05D4\u05D7\u05D1\u05E8\u05D9\u05DD \u05D1\u05D3\u05E3 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05D1\u05D0\u05EA\u05E8.'
  },
  // A new group opened because enough friends joined, for its members (groupOpened.ts).
  group_opened: {
    version: 1,
    samples: ["Tuesday Book Club"],
    en: `Hi, it's Dewey from Shelf. Your group "{{1}}" is open now, because enough friends have joined. Its members can borrow each other's books from today. Text me "books" to see what there is.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E9\u05DC\u05DB\u05DD "{{1}}" \u05E0\u05E4\u05EA\u05D7\u05D4, \u05DB\u05D9 \u05D4\u05E6\u05D8\u05E8\u05E4\u05D5 \u05D0\u05DC\u05D9\u05D4 \u05DE\u05E1\u05E4\u05D9\u05E7 \u05D7\u05D1\u05E8\u05D9\u05DD. \u05DE\u05D4\u05D9\u05D5\u05DD \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D1\u05D4 \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DE\u05D4\u05E9\u05E0\u05D9. \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 "\u05E1\u05E4\u05E8\u05D9\u05DD" \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05DE\u05D4 \u05D9\u05E9.'
  },
  // What's new on Shelf, for its admins only (sendAdminUpdates).
  admin_update: {
    version: 1,
    samples: ['Noa Levi joined Shelf, added 3 books; Sam Cohen asked to borrow "Dune"'],
    long: [1],
    buttons: [["updates:stop", { en: "Stop updates", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05E2\u05D3\u05DB\u05D5\u05E0\u05D9\u05DD" }]],
    en: "Hi, it's Dewey from Shelf with the admin update you asked for. New activity: {{1}}. The numbers are on your admin page.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05E2\u05D3\u05DB\u05D5\u05DF \u05D4\u05DE\u05E0\u05D4\u05DC\u05D9\u05DD \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD. \u05E4\u05E2\u05D9\u05DC\u05D5\u05EA \u05D7\u05D3\u05E9\u05D4: {{1}}. \u05D4\u05DE\u05E1\u05E4\u05E8\u05D9\u05DD \u05DE\u05D7\u05DB\u05D9\u05DD \u05D1\u05D3\u05E3 \u05D4\u05E0\u05D9\u05D4\u05D5\u05DC."
  },
  // Something Dewey can't do yet, for Shelf's admins only (sendIdeaAsks).
  idea_ask: {
    version: 1,
    samples: ["Audiobooks", "a1b2c3"],
    buttons: [["idea:yes:{{2}}", { en: "Yes, build it", he: "\u05DB\u05DF, \u05DC\u05D1\u05E0\u05D5\u05EA" }], ["idea:no:{{2}}", { en: "Not now", he: "\u05DC\u05D0 \u05E2\u05DB\u05E9\u05D9\u05D5" }]],
    en: `Hi, it's Dewey from Shelf. Someone would like something I can't do yet: "{{1}}". Should we build it?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D1\u05D9\u05E7\u05E9\u05D5 \u05DE\u05DE\u05E0\u05D9 \u05DE\u05E9\u05D4\u05D5 \u05E9\u05D0\u05E0\u05D9 \u05E2\u05D5\u05D3 \u05DC\u05D0 \u05D9\u05D5\u05D3\u05E2 \u05DC\u05E2\u05E9\u05D5\u05EA: "{{1}}". \u05DC\u05D1\u05E0\u05D5\u05EA \u05D0\u05EA \u05D6\u05D4?'
  },
  // Something about a street bookcase that needs a person, for Shelf's admins only (sendBookcaseAsks).
  bookcase_ask: {
    version: 1,
    samples: ['Someone says the bookcase at Rothschild 12, Tel Aviv is gone: "The city took it away". Remove it from the map?', "a1b2c3"],
    long: [1],
    buttons: [["bookcase:yes:{{2}}", { en: "Yes", he: "\u05DB\u05DF" }], ["bookcase:no:{{2}}", { en: "No", he: "\u05DC\u05D0" }]],
    en: "Hi, it's Dewey from Shelf. A street bookcase needs your decision. {{1}} The details are on your admin page, under Bookcases.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05E6\u05E8\u05D9\u05DA \u05D4\u05D7\u05DC\u05D8\u05D4 \u05E9\u05DC\u05DB\u05DD \u05E2\u05DC \u05E1\u05E4\u05E8\u05D9\u05D9\u05EA \u05E8\u05D7\u05D5\u05D1. {{1}} \u05D4\u05E4\u05E8\u05D8\u05D9\u05DD \u05D1\u05D3\u05E3 \u05D4\u05E0\u05D9\u05D4\u05D5\u05DC, \u05EA\u05D7\u05EA \u05E1\u05E4\u05E8\u05D9\u05D5\u05EA \u05E8\u05D7\u05D5\u05D1."
  },
  // The reading reminder someone asked for (sendReadingNudges).
  reading_nudge: {
    version: 1,
    samples: ["Piranesi"],
    buttons: [["reading:stop", { en: "Stop reminders", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05EA\u05D6\u05DB\u05D5\u05E8\u05D5\u05EA" }]],
    en: `Hi, it's Dewey from Shelf with the reading reminder you asked for. Read "{{1}}" for 5 minutes, then tell me what page you get to.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05EA\u05D6\u05DB\u05D5\u05E8\u05EA \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD. \u05E7\u05E8\u05D0\u05D5 \u05D0\u05EA "{{1}}" \u05D1\u05DE\u05E9\u05DA 5 \u05D3\u05E7\u05D5\u05EA, \u05D5\u05D0\u05D6 \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05DC\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D4\u05D2\u05E2\u05EA\u05DD.'
  },
  // The daily check-in someone said yes to (sendReadingNudges), with a book and without.
  reading_checkin: {
    version: 1,
    samples: ["Piranesi"],
    buttons: [["reading:later", { en: "Not today", he: "\u05DC\u05D0 \u05D4\u05D9\u05D5\u05DD" }], ["reading:stop", { en: "Turn this off", he: "\u05DC\u05DB\u05D1\u05D5\u05EA" }]],
    en: `Did you read "{{1}}" today? If so, tell me what page you're on and I'll keep track of it for you. You can always turn this off.`,
    he: '\u05E7\u05E8\u05D0\u05EA\u05DD \u05D4\u05D9\u05D5\u05DD \u05D0\u05EA "{{1}}"? \u05D0\u05DD \u05DB\u05DF, \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D1\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D0\u05EA\u05DD \u05D5\u05D0\u05E0\u05D9 \u05D0\u05E2\u05E7\u05D5\u05D1 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DB\u05DD. \u05EA\u05DE\u05D9\u05D3 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05DB\u05D1\u05D5\u05EA \u05D0\u05EA \u05D4\u05E9\u05D0\u05DC\u05D4 \u05D4\u05D6\u05D0\u05EA.'
  },
  reading_checkin_new: {
    version: 1,
    samples: [],
    buttons: [["reading:later", { en: "Not today", he: "\u05DC\u05D0 \u05D4\u05D9\u05D5\u05DD" }], ["reading:stop", { en: "Turn this off", he: "\u05DC\u05DB\u05D1\u05D5\u05EA" }]],
    en: "Did you read today? If so, tell me the name of the book and what page you're on, and I'll keep track of it for you. You can always turn this off.",
    he: "\u05E7\u05E8\u05D0\u05EA\u05DD \u05D4\u05D9\u05D5\u05DD? \u05D0\u05DD \u05DB\u05DF, \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D0\u05EA \u05E9\u05DD \u05D4\u05E1\u05E4\u05E8 \u05D5\u05D1\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D0\u05EA\u05DD, \u05D5\u05D0\u05E0\u05D9 \u05D0\u05E2\u05E7\u05D5\u05D1 \u05D1\u05E9\u05D1\u05D9\u05DC\u05DB\u05DD. \u05EA\u05DE\u05D9\u05D3 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05DB\u05D1\u05D5\u05EA \u05D0\u05EA \u05D4\u05E9\u05D0\u05DC\u05D4 \u05D4\u05D6\u05D0\u05EA."
  },
  // The weekly summary someone said yes to (sendReadingWeek).
  reading_week: {
    version: 1,
    samples: ["43", "3", "2"],
    buttons: [["week:stop", { en: "Stop weekly summary", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05E1\u05D9\u05DB\u05D5\u05DD \u05E9\u05D1\u05D5\u05E2\u05D9" }]],
    en: "Hi, it's Dewey from Shelf with the weekly reading summary you asked for. Pages read in the last 7 days: {{1}}. Days with reading: {{2}}. Books: {{3}}. To add to it, text me the page you're on.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05E1\u05D9\u05DB\u05D5\u05DD \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05E9\u05D1\u05D5\u05E2\u05D9 \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD. \u05E2\u05DE\u05D5\u05D3\u05D9\u05DD \u05E9\u05E7\u05E8\u05D0\u05EA\u05DD \u05D1-7 \u05D4\u05D9\u05DE\u05D9\u05DD \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD: {{1}}. \u05D9\u05DE\u05D9\u05DD \u05E2\u05DD \u05E7\u05E8\u05D9\u05D0\u05D4: {{2}}. \u05E1\u05E4\u05E8\u05D9\u05DD: {{3}}. \u05DB\u05D3\u05D9 \u05DC\u05D4\u05D5\u05E1\u05D9\u05E3, \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D1\u05D0\u05D9\u05D6\u05D4 \u05E2\u05DE\u05D5\u05D3 \u05D0\u05EA\u05DD."
  },
  // New books from friends and groups, once a week (sendWeeklyDigest), and the same together
  // with the reading summary for those who get that (sendReadingWeek).
  new_books: {
    version: 1,
    samples: ['"Piranesi" (Noa Levi), "Dune" (Sam Cohen) and 4 more'],
    buttons: [["books:stop", { en: "Stop weekly list", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05E8\u05E9\u05D9\u05DE\u05D4 \u05E9\u05D1\u05D5\u05E2\u05D9\u05EA" }]],
    en: `Hi, it's Dewey from Shelf with your weekly list of new books you can borrow from friends and groups: {{1}}. To see them, text me "books".`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05D4\u05E8\u05E9\u05D9\u05DE\u05D4 \u05D4\u05E9\u05D1\u05D5\u05E2\u05D9\u05EA \u05E9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D7\u05D3\u05E9\u05D9\u05DD \u05E9\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05D7\u05D1\u05E8\u05D9\u05DD \u05D5\u05DE\u05E7\u05D1\u05D5\u05E6\u05D5\u05EA: {{1}}. \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D5\u05EA\u05DD, \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 "\u05E1\u05E4\u05E8\u05D9\u05DD".'
  },
  reading_week_books: {
    version: 1,
    samples: ["43", "3", "2", '"Piranesi" (Noa Levi), "Dune" (Sam Cohen) and 4 more'],
    buttons: [["week:stop", { en: "Stop weekly summary", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05E1\u05D9\u05DB\u05D5\u05DD \u05E9\u05D1\u05D5\u05E2\u05D9" }], ["books:stop", { en: "Stop weekly list", he: "\u05DC\u05D4\u05E4\u05E1\u05D9\u05E7 \u05E8\u05E9\u05D9\u05DE\u05D4 \u05E9\u05D1\u05D5\u05E2\u05D9\u05EA" }]],
    en: `Hi, it's Dewey from Shelf with the weekly reading summary you asked for. Pages read in the last 7 days: {{1}}. Days with reading: {{2}}. Books: {{3}}. New books you can borrow from friends and groups: {{4}}. To see them, text me "books".`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf \u05E2\u05DD \u05E1\u05D9\u05DB\u05D5\u05DD \u05D4\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D4\u05E9\u05D1\u05D5\u05E2\u05D9 \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD. \u05E2\u05DE\u05D5\u05D3\u05D9\u05DD \u05E9\u05E7\u05E8\u05D0\u05EA\u05DD \u05D1-7 \u05D4\u05D9\u05DE\u05D9\u05DD \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD: {{1}}. \u05D9\u05DE\u05D9\u05DD \u05E2\u05DD \u05E7\u05E8\u05D9\u05D0\u05D4: {{2}}. \u05E1\u05E4\u05E8\u05D9\u05DD: {{3}}. \u05E1\u05E4\u05E8\u05D9\u05DD \u05D7\u05D3\u05E9\u05D9\u05DD \u05E9\u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE\u05D7\u05D1\u05E8\u05D9\u05DD \u05D5\u05DE\u05E7\u05D1\u05D5\u05E6\u05D5\u05EA: {{4}}. \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D5\u05EA\u05DD, \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 "\u05E1\u05E4\u05E8\u05D9\u05DD".'
  },
  // A friend or group invite was used (server/agent/invite.js).
  invite_joined: {
    version: 1,
    samples: ["Noa Levi"],
    en: `Hi, it's Dewey from Shelf. {{1}} joined through your invite link and can now see your books. To undo it, reply "remove" and their name.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA \u05D7\u05D3\u05E9\u05D4 \u05D3\u05E8\u05DA \u05E7\u05D9\u05E9\u05D5\u05E8 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05DC\u05DB\u05DD: {{1}}. \u05DE\u05E2\u05DB\u05E9\u05D9\u05D5 \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC\u05DB\u05DD \u05D2\u05DC\u05D5\u05D9\u05D9\u05DD \u05E9\u05DD. \u05DB\u05D3\u05D9 \u05DC\u05D1\u05D8\u05DC, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E9\u05D9\u05D1 "\u05DC\u05D4\u05E1\u05D9\u05E8" \u05D5\u05D0\u05EA \u05D4\u05E9\u05DD.'
  },
  invite_far: {
    version: 1,
    samples: ["Noa Levi"],
    en: "Hi, it's Dewey from Shelf. {{1}} joined through your invite link. They're too far away to swap books, so you're not connected.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA \u05D7\u05D3\u05E9\u05D4 \u05D3\u05E8\u05DA \u05E7\u05D9\u05E9\u05D5\u05E8 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05DC\u05DB\u05DD: {{1}}. \u05D4\u05DE\u05E8\u05D7\u05E7 \u05D1\u05D9\u05E0\u05D9\u05DB\u05DD \u05D2\u05D3\u05D5\u05DC \u05DE\u05D3\u05D9 \u05DC\u05D4\u05D7\u05DC\u05E4\u05EA \u05E1\u05E4\u05E8\u05D9\u05DD, \u05D0\u05D6 \u05DC\u05D0 \u05D7\u05D9\u05D1\u05E8\u05EA\u05D9 \u05D1\u05D9\u05E0\u05D9\u05DB\u05DD."
  },
  // Deposits (functions/shared/deposits.ts): only from people who aren't friends, or whom the lender doesn't know.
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
  // Their saved card is used (savedCards.ts), so it needs no button.
  deposit_card_used: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20"],
    en: `Hi, it's Dewey from Shelf. {{1}} approved your request to borrow "{{2}}" with a {{3}} deposit, on the card you saved. Nothing is charged unless the book never comes back.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DA \u05D0\u05D5\u05E9\u05E8\u05D4 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}: \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05E2\u05DD \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05E9\u05DC {{3}}, \u05E2\u05DC \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E9\u05E9\u05DE\u05E8\u05EA. \u05DC\u05D0 \u05D9\u05D4\u05D9\u05D4 \u05D7\u05D9\u05D5\u05D1, \u05D0\u05DC\u05D0 \u05D0\u05DD \u05D4\u05E1\u05E4\u05E8 \u05DC\u05D0 \u05D9\u05D7\u05D6\u05D5\u05E8.'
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
  deposit_damage_claimed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "$20", "Sunday, January 10", "deposit"],
    buttons: [["deposit:see:{{5}}", { en: "See and answer", he: "\u05DC\u05E6\u05E4\u05D9\u05D9\u05D4 \u05D5\u05DC\u05EA\u05E9\u05D5\u05D1\u05D4" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} says "{{2}}" came back badly damaged and asks you to pay {{3}} for another copy. Your card is charged only if you agree. Tap below to see the photo. You can answer until {{4}}, and saying no is fine too.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05E4\u05D9 {{1}}, \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D7\u05D6\u05E8 \u05E2\u05DD \u05E0\u05D6\u05E7 \u05E8\u05E6\u05D9\u05E0\u05D9, \u05D5\u05D4\u05EA\u05D1\u05E7\u05E9\u05EA\u05DD \u05DC\u05E9\u05DC\u05DD {{3}} \u05E2\u05D1\u05D5\u05E8 \u05E2\u05D5\u05EA\u05E7 \u05D0\u05D7\u05E8. \u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D9\u05D7\u05D5\u05D9\u05D1 \u05E8\u05E7 \u05D0\u05DD \u05EA\u05E1\u05DB\u05D9\u05DE\u05D5. \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05D4\u05EA\u05DE\u05D5\u05E0\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E2\u05E0\u05D5\u05EA \u05E2\u05D3 {{4}}, \u05D5\u05D2\u05DD \u05DC\u05D0 \u05D4\u05D9\u05D0 \u05EA\u05E9\u05D5\u05D1\u05D4.'
  },
  deposit_damage_charged: {
    version: 1,
    samples: ["Piranesi", "$20"],
    en: `Hi, it's Dewey from Shelf. You agreed to pay for another copy of "{{1}}", and your card was charged {{2}}. Thank you!`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05DB\u05DE\u05EA\u05DD \u05DC\u05E9\u05DC\u05DD \u05E2\u05D1\u05D5\u05E8 \u05E2\u05D5\u05EA\u05E7 \u05D0\u05D7\u05E8 \u05E9\u05DC "{{1}}", \u05D5\u05D4\u05DB\u05E8\u05D8\u05D9\u05E1 \u05E9\u05DC\u05DA \u05D7\u05D5\u05D9\u05D1 \u05D1-{{2}}. \u05EA\u05D5\u05D3\u05D4!'
  },
  deposit_damage_settle: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} didn't agree to pay for another copy of "{{2}}", so nothing was charged. Anything more is between the two of you.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05D0 \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D4\u05E1\u05DB\u05DE\u05D4 \u05DE-{{1}} \u05DC\u05E9\u05DC\u05DD \u05E2\u05D1\u05D5\u05E8 \u05E2\u05D5\u05EA\u05E7 \u05D0\u05D7\u05E8 \u05E9\u05DC "{{2}}", \u05D5\u05DC\u05DB\u05DF \u05DC\u05D0 \u05D4\u05D9\u05D4 \u05D7\u05D9\u05D5\u05D1. \u05DE\u05DB\u05D0\u05DF \u05D6\u05D4 \u05D1\u05D9\u05E0\u05D9\u05DB\u05DD.'
  },
  // The video, for people who joined before it was in the hello (sendVideoLink).
  how_it_works: {
    version: 1,
    samples: [],
    en: "Hi, it's Dewey from Shelf. When you joined, I forgot to show you how Shelf works. Watch our 1-minute video: https://shelf.is/watch/en",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DB\u05E9\u05D4\u05E6\u05D8\u05E8\u05E4\u05EA\u05DD \u05E9\u05DB\u05D7\u05EA\u05D9 \u05DC\u05D4\u05E8\u05D0\u05D5\u05EA \u05DC\u05DB\u05DD \u05D0\u05D9\u05DA Shelf \u05E2\u05D5\u05D1\u05D3. \u05D4\u05E0\u05D4 \u05E1\u05E8\u05D8\u05D5\u05DF \u05E9\u05DC \u05D3\u05E7\u05D4: https://shelf.is/watch/he"
  },
  // Books of theirs that no catalogue has a cover for (sendCoverAsks).
  cover_missing: {
    version: 1,
    samples: ["Piranesi"],
    en: `Hi, it's Dewey from Shelf. Your book "{{1}}" has no cover on your shelf, because I couldn't find one. Send me a photo of the front and I'll add it.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{1}}" \u05D0\u05D9\u05DF \u05EA\u05DE\u05D5\u05E0\u05EA \u05DB\u05E8\u05D9\u05DB\u05D4 \u05E2\u05DC \u05D4\u05DE\u05D3\u05E3, \u05DB\u05D9 \u05DC\u05D0 \u05DE\u05E6\u05D0\u05EA\u05D9 \u05D0\u05D7\u05EA. \u05E9\u05DC\u05D7\u05D5 \u05DC\u05D9 \u05EA\u05DE\u05D5\u05E0\u05D4 \u05E9\u05DC \u05D4\u05DB\u05E8\u05D9\u05DB\u05D4 \u05D4\u05E7\u05D3\u05DE\u05D9\u05EA \u05D5\u05D0\u05D5\u05E1\u05D9\u05E3 \u05D0\u05D5\u05EA\u05D4.'
  },
  covers_missing: {
    version: 1,
    samples: ["Piranesi, Dune, Walden and 2 more"],
    en: "Hi, it's Dewey from Shelf. Some of your books have no cover on your shelf, because I couldn't find one: {{1}}. Send me a photo of each front, one book at a time, and I'll add them.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05DB\u05DE\u05D4 \u05DE\u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC\u05DB\u05DD \u05D0\u05D9\u05DF \u05EA\u05DE\u05D5\u05E0\u05EA \u05DB\u05E8\u05D9\u05DB\u05D4 \u05E2\u05DC \u05D4\u05DE\u05D3\u05E3, \u05DB\u05D9 \u05DC\u05D0 \u05DE\u05E6\u05D0\u05EA\u05D9: {{1}}. \u05E9\u05DC\u05D7\u05D5 \u05DC\u05D9 \u05EA\u05DE\u05D5\u05E0\u05D4 \u05E9\u05DC \u05DB\u05DC \u05DB\u05E8\u05D9\u05DB\u05D4 \u05E7\u05D3\u05DE\u05D9\u05EA, \u05E1\u05E4\u05E8 \u05D0\u05D7\u05D3 \u05D1\u05DB\u05DC \u05EA\u05DE\u05D5\u05E0\u05D4, \u05D5\u05D0\u05D5\u05E1\u05D9\u05E3 \u05D0\u05D5\u05EA\u05DF."
  },
  let_in: {
    version: 1,
    samples: [],
    en: "Hi, it's Dewey from Shelf. There's room for you now, so you're off the waitlist and your shelf is ready. What book are you reading? Text me the title or a photo.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E4\u05E0\u05D4 \u05DC\u05DB\u05DD \u05DE\u05E7\u05D5\u05DD, \u05D0\u05D6 \u05D9\u05E6\u05D0\u05EA\u05DD \u05DE\u05E8\u05E9\u05D9\u05DE\u05EA \u05D4\u05D4\u05DE\u05EA\u05E0\u05D4 \u05D5\u05D4\u05DE\u05D3\u05E3 \u05E9\u05DC\u05DB\u05DD \u05DE\u05D5\u05DB\u05DF. \u05D0\u05D9\u05D6\u05D4 \u05E1\u05E4\u05E8 \u05D0\u05EA\u05DD \u05E7\u05D5\u05E8\u05D0\u05D9\u05DD? \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D0\u05EA \u05D4\u05E9\u05DD \u05D0\u05D5 \u05E9\u05DC\u05D7\u05D5 \u05EA\u05DE\u05D5\u05E0\u05D4."
  },
  // How an approved book changes hands (functions/arrangeHandover.ts, server/agent/handover.js).
  // An address or a door code is only ever sent in a chat, never inside approved wording: later
  // than a day after someone's last message they get a button that shows it (`hand:where`).
  pickup_ready: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:where:{{3}}", { en: "Show me where", he: "\u05D0\u05D9\u05E4\u05D4 \u05D4\u05E1\u05E4\u05E8?" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} left "{{2}}", which you asked to borrow, for you to pick up. Tap below and I'll tell you where it is.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05E9\u05D1\u05D9\u05E7\u05E9\u05EA\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05DE-{{1}} \u05DE\u05D7\u05DB\u05D4 \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3. \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05D5\u05D0\u05DB\u05EA\u05D5\u05D1 \u05DC\u05DB\u05DD \u05D0\u05D9\u05E4\u05D4 \u05D4\u05D5\u05D0.'
  },
  // The lender asked to remind them (arrangeHandover, "remind").
  pickup_reminder: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:got:{{3}}", { en: "I picked it up", he: "\u05D0\u05E1\u05E4\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8" }], ["hand:where:{{3}}", { en: "Show me where", he: "\u05D0\u05D9\u05E4\u05D4 \u05D4\u05E1\u05E4\u05E8?" }]],
    en: `Hi, it's Dewey from Shelf. A reminder from {{1}}: "{{2}}" is still waiting for you to pick up. Do you have it already, or shall I show you where it is?`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05EA\u05D6\u05DB\u05D5\u05E8\u05EA \u05DE-{{1}}: \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05D7\u05DB\u05D4 \u05DC\u05DB\u05DD \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3. \u05D4\u05D5\u05D0 \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC\u05DB\u05DD, \u05D0\u05D5 \u05E9\u05D0\u05DB\u05EA\u05D5\u05D1 \u05DC\u05DB\u05DD \u05D0\u05D9\u05E4\u05D4 \u05D4\u05D5\u05D0?'
  },
  // They haven't come for it: a courier instead, or cancel (arrangeHandover, "remind" with courier).
  courier_offer: {
    version: 2,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:courier:{{3}}", { en: "Yes, a courier", he: "\u05DB\u05DF, \u05E9\u05DC\u05D9\u05D7" }], ["hand:cancel:{{3}}", { en: "Cancel my request", he: "\u05DC\u05D1\u05D8\u05DC \u05D0\u05EA \u05D4\u05D1\u05E7\u05E9\u05D4" }], ["hand:got:{{3}}", { en: "I have it already", he: "\u05D4\u05E1\u05E4\u05E8 \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC\u05D9" }]],
    en: `Hi, it's Dewey from Shelf. You haven't picked up "{{2}}" from {{1}} yet. It's still waiting for you, free to pick up. Would you like us to set up a courier for you? You'd pay what the courier costs. And if you don't need the book any more, that's fine, you can cancel.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05DE-{{1}} \u05E2\u05D5\u05D3 \u05DC\u05D0 \u05E0\u05D0\u05E1\u05E3. \u05D4\u05D5\u05D0 \u05E2\u05D3\u05D9\u05D9\u05DF \u05DE\u05D7\u05DB\u05D4 \u05DC\u05DB\u05DD, \u05D5\u05D4\u05D0\u05D9\u05E1\u05D5\u05E3 \u05D1\u05D7\u05D9\u05E0\u05DD. \u05E8\u05D5\u05E6\u05D9\u05DD \u05E9\u05E0\u05D0\u05E8\u05D2\u05DF \u05DC\u05DB\u05DD \u05E9\u05DC\u05D9\u05D7? \u05D4\u05EA\u05E9\u05DC\u05D5\u05DD \u05D4\u05D5\u05D0 \u05E8\u05E7 \u05DE\u05D4 \u05E9\u05D4\u05E9\u05DC\u05D9\u05D7 \u05E2\u05D5\u05DC\u05D4. \u05D5\u05D0\u05DD \u05DB\u05D1\u05E8 \u05D0\u05D9\u05DF \u05E6\u05D5\u05E8\u05DA \u05D1\u05E1\u05E4\u05E8, \u05D6\u05D4 \u05D1\u05E1\u05D3\u05E8, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05D8\u05DC.'
  },
  // Nobody came for it (pickupNotices.ts): told a day before, then cancelled, and both are told.
  // Plain news about their own request: anything that sounds like an offer, Meta files as marketing.
  pickup_last_call: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:notyet:{{3}}", { en: "I still want it", he: "\u05E2\u05D3\u05D9\u05D9\u05DF \u05E8\u05D5\u05E6\u05D9\u05DD \u05D0\u05D5\u05EA\u05D5" }], ["hand:got:{{3}}", { en: "I have it already", he: "\u05D4\u05E1\u05E4\u05E8 \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC\u05D9" }], ["hand:cancel:{{3}}", { en: "Cancel my request", he: "\u05DC\u05D1\u05D8\u05DC \u05D0\u05EA \u05D4\u05D1\u05E7\u05E9\u05D4" }]],
    en: `Hi, it's Dewey from Shelf. Your request to borrow "{{2}}" from {{1}}: the book is ready, and it hasn't been picked up yet. If I don't hear from you by tomorrow, the request will be cancelled.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05DC\u05D2\u05D1\u05D9 \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05DE-{{1}}: \u05D4\u05E1\u05E4\u05E8 \u05DE\u05D5\u05DB\u05DF \u05D5\u05E2\u05D5\u05D3 \u05DC\u05D0 \u05E0\u05D0\u05E1\u05E3. \u05D0\u05DD \u05DC\u05D0 \u05D0\u05E9\u05DE\u05E2 \u05DE\u05DB\u05DD \u05E2\u05D3 \u05DE\u05D7\u05E8, \u05D4\u05D1\u05E7\u05E9\u05D4 \u05EA\u05D1\u05D5\u05D8\u05DC.'
  },
  pickup_expired: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "3", "request"],
    buttons: [["hand:again:{{4}}", { en: "Request it again", he: "\u05DC\u05D1\u05E7\u05E9 \u05E9\u05D5\u05D1" }], ["hand:got:{{4}}", { en: "I have it already", he: "\u05D4\u05E1\u05E4\u05E8 \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC\u05D9" }]],
    en: `Hi, it's Dewey from Shelf. Your request to borrow "{{2}}" from {{1}} was cancelled, because the book waited {{3}} days and wasn't picked up. If you still need it, you can request it again.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D1\u05E7\u05E9\u05D4 \u05E9\u05DC\u05DB\u05DD \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05EA "{{2}}" \u05DE-{{1}} \u05D1\u05D5\u05D8\u05DC\u05D4, \u05DB\u05D9 \u05D4\u05E1\u05E4\u05E8 \u05D7\u05D9\u05DB\u05D4 {{3}} \u05D9\u05DE\u05D9\u05DD \u05D5\u05DC\u05D0 \u05E0\u05D0\u05E1\u05E3. \u05D0\u05DD \u05D0\u05EA\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05E6\u05E8\u05D9\u05DB\u05D9\u05DD \u05D0\u05D5\u05EA\u05D5, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05E9\u05D5\u05D1.'
  },
  pickup_not_collected: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "3", "request"],
    buttons: [["hand:got:{{4}}", { en: "They have it", he: "\u05D4\u05E1\u05E4\u05E8 \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC\u05DD" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} didn't pick up your book "{{2}}" for {{3}} days, so I cancelled their request. You can take the book back in, and others can borrow it again.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{2}}" \u05D7\u05D9\u05DB\u05D4 {{3}} \u05D9\u05DE\u05D9\u05DD \u05DC-{{1}} \u05D5\u05DC\u05D0 \u05E0\u05D0\u05E1\u05E3, \u05D0\u05D6 \u05D1\u05D9\u05D8\u05DC\u05EA\u05D9 \u05D0\u05EA \u05D4\u05D1\u05E7\u05E9\u05D4. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05DB\u05E0\u05D9\u05E1 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05D7\u05D6\u05E8\u05D4, \u05D5\u05D0\u05D7\u05E8\u05D9\u05DD \u05D9\u05DB\u05D5\u05DC\u05D9\u05DD \u05E9\u05D5\u05D1 \u05DC\u05E9\u05D0\u05D5\u05DC \u05D0\u05D5\u05EA\u05D5.'
  },
  courier_wanted: {
    version: 2,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} would like a courier to bring them "{{2}}". I can't book one yet, so please agree on a time and the price with them, and then order it.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D1\u05E7\u05E9\u05D4 \u05DE-{{1}} \u05DC\u05E7\u05D1\u05DC \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05E2\u05DD \u05E9\u05DC\u05D9\u05D7. \u05E2\u05D5\u05D3 \u05D0\u05D9\u05DF \u05DC\u05D9 \u05D0\u05E4\u05E9\u05E8\u05D5\u05EA \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05E9\u05DC\u05D9\u05D7, \u05D0\u05D6 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05EA\u05D0\u05DD \u05D1\u05D9\u05E0\u05D9\u05DB\u05DD \u05D6\u05DE\u05DF \u05D5\u05DE\u05D7\u05D9\u05E8, \u05D5\u05D0\u05D6 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF.'
  },
  meet_suggested: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:where:{{3}}", { en: "Show me", he: "\u05DC\u05D4\u05E6\u05D9\u05D2" }]],
    en: `Hi, it's Dewey from Shelf. {{1}} suggested a time and place to hand over "{{2}}". Tap below to see it and answer.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E7\u05D1\u05DC\u05D4 \u05D4\u05E6\u05E2\u05D4 \u05DE-{{1}} \u05DC\u05D6\u05DE\u05DF \u05D5\u05DC\u05DE\u05E7\u05D5\u05DD \u05DC\u05DE\u05E1\u05D9\u05E8\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}". \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF \u05DB\u05D3\u05D9 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D5\u05EA\u05D4 \u05D5\u05DC\u05E2\u05E0\u05D5\u05EA.'
  },
  meet_agreed: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} said yes to the time and place you suggested for handing over "{{2}}", so your plan is set.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D6\u05DE\u05DF \u05D5\u05D4\u05DE\u05E7\u05D5\u05DD \u05E9\u05D4\u05E6\u05E2\u05EA\u05DD \u05DC\u05DE\u05E1\u05D9\u05E8\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05D0\u05D5\u05E9\u05E8\u05D5 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D0\u05D6 \u05D4\u05DB\u05D5\u05DC \u05DE\u05E1\u05D5\u05D3\u05E8.'
  },
  picked_up: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} picked up your book "{{2}}", so it's marked as lent now.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{2}}" \u05E0\u05D0\u05E1\u05E3 \u05E2\u05DC \u05D9\u05D3\u05D9 {{1}}, \u05D5\u05DC\u05DB\u05DF \u05D4\u05D5\u05D0 \u05DE\u05E1\u05D5\u05DE\u05DF \u05E2\u05DB\u05E9\u05D9\u05D5 \u05DB\u05DE\u05D5\u05E9\u05D0\u05DC.'
  },
  // Has the book changed hands? (sendHandoverChecks), to the borrower and to the lender.
  got_book_check: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["hand:got:{{3}}", { en: "Yes, I have it", he: "\u05DB\u05DF, \u05D4\u05E1\u05E4\u05E8 \u05D0\u05E6\u05DC\u05D9" }], ["hand:notyet:{{3}}", { en: "Not yet", he: "\u05E2\u05D5\u05D3 \u05DC\u05D0" }]],
    en: `Hi, it's Dewey from Shelf. Do you have "{{2}}" from {{1}} yet? If you do, I'll note that it's with you.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05DE-{{1}} \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC\u05DB\u05DD? \u05D0\u05DD \u05DB\u05DF, \u05D0\u05E8\u05E9\u05D5\u05DD \u05E9\u05D4\u05D5\u05D0 \u05D0\u05E6\u05DC\u05DB\u05DD.'
  },
  handed_over_check: {
    version: 1,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [["lend:handover:{{3}}", { en: "Yes", he: "\u05DB\u05DF" }], ["hand:notyet:{{3}}", { en: "Not yet", he: "\u05E2\u05D5\u05D3 \u05DC\u05D0" }]],
    en: `Hi, it's Dewey from Shelf. Does {{1}} have your book "{{2}}" yet? If so, I'll mark it as lent for you.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{2}}" \u05DB\u05D1\u05E8 \u05D0\u05E6\u05DC {{1}}? \u05D0\u05DD \u05DB\u05DF, \u05D0\u05E1\u05DE\u05DF \u05D0\u05D5\u05EA\u05D5 \u05DB\u05DE\u05D5\u05E9\u05D0\u05DC.'
  },
  // A book is back (sendRatingAsks): one question to each of the two people. A bare number answers it.
  rate_borrower: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. {{1}} returned your book "{{2}}". How many stars would you give {{1}} as a borrower? Reply with a number from 1 to 5. {{1}} will see your rating.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E1\u05E4\u05E8 \u05E9\u05DC\u05DB\u05DD "{{2}}" \u05D7\u05D6\u05E8 \u05DE-{{1}}. \u05DB\u05DE\u05D4 \u05DB\u05D5\u05DB\u05D1\u05D9\u05DD \u05DE\u05D2\u05D9\u05E2\u05D9\u05DD \u05DC-{{1}} \u05E2\u05DC \u05D4\u05D4\u05E9\u05D0\u05DC\u05D4? \u05D4\u05E9\u05D9\u05D1\u05D5 \u05D1\u05DE\u05E1\u05E4\u05E8 \u05DE-1 \u05E2\u05D3 5. \u05D4\u05D3\u05D9\u05E8\u05D5\u05D2 \u05D9\u05D4\u05D9\u05D4 \u05D2\u05DC\u05D5\u05D9 \u05DC-{{1}} \u05D1-Shelf.'
  },
  rate_lender: {
    version: 1,
    samples: ["Noa Levi", "Piranesi"],
    en: `Hi, it's Dewey from Shelf. You returned "{{2}}" to {{1}}. How many stars would you give {{1}} as a lender? Reply with a number from 1 to 5. {{1}} will see your rating.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05D7\u05D6\u05E8\u05EA\u05DD \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05DC-{{1}}. \u05DB\u05DE\u05D4 \u05DB\u05D5\u05DB\u05D1\u05D9\u05DD \u05DE\u05D2\u05D9\u05E2\u05D9\u05DD \u05DC-{{1}} \u05E2\u05DC \u05D4\u05D4\u05E9\u05D0\u05DC\u05D4? \u05D4\u05E9\u05D9\u05D1\u05D5 \u05D1\u05DE\u05E1\u05E4\u05E8 \u05DE-1 \u05E2\u05D3 5. \u05D4\u05D3\u05D9\u05E8\u05D5\u05D2 \u05D9\u05D4\u05D9\u05D4 \u05D2\u05DC\u05D5\u05D9 \u05DC-{{1}} \u05D1-Shelf.'
  },
  handover: {
    version: 2,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["hand:pickup:{{3}}", { en: "Leave for pickup", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3", ar: "\u0623\u062A\u0631\u0643\u0647 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645", es: "Dejarlo listo", fr: "Le d\xE9poser", de: "Zum Abholen", hi: "\u0915\u0939\u0940\u0902 \u0930\u0916 \u0926\u0942\u0901\u0917\u093E", pt: "Deixar para retirar", zh: "\u653E\u5728\u67D0\u5904\u81EA\u53D6" }],
      ["hand:meet:{{3}}", { en: "Meet up", he: "\u05DC\u05D4\u05D9\u05E4\u05D2\u05E9", ar: "\u0646\u0644\u062A\u0642\u064A", es: "Quedar", fr: "Se retrouver", de: "Treffen", hi: "\u092E\u093F\u0932\u0915\u0930", pt: "Encontrar", zh: "\u89C1\u9762" }],
      ["lend:handover:{{3}}", { en: "I handed it over", he: "\u05DE\u05E1\u05E8\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8", ar: "\u0633\u0644\u0651\u0645\u062A \u0627\u0644\u0643\u062A\u0627\u0628", es: "Ya lo entregu\xE9", fr: "Je l'ai remis", de: "Buch \xFCbergeben", hi: "\u0915\u093F\u0924\u093E\u092C \u0926\u0947 \u0926\u0940", pt: "J\xE1 entreguei", zh: "\u4E66\u5DF2\u4EA4\u7ED9\u5BF9\u65B9" }]
    ],
    en: `\u2713 {{1}} knows it's a yes. How should they get "{{2}}"? You can leave it somewhere for them to pick up, or meet, and I'll pass on the details.`,
    he: '\u2713 \u05D4\u05D5\u05D3\u05E2\u05EA\u05D9 \u05DC-{{1}} \u05E9\u05D0\u05D9\u05E9\u05E8\u05EA\u05DD. \u05D0\u05D9\u05DA \u05DC\u05DE\u05E1\u05D5\u05E8 \u05D0\u05EA "{{2}}"? \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05DE\u05E7\u05D5\u05DD \u05E9\u05E0\u05D5\u05D7 \u05DC\u05D0\u05E1\u05D5\u05E3 \u05DE\u05DE\u05E0\u05D5, \u05D0\u05D5 \u05DC\u05D4\u05D9\u05E4\u05D2\u05E9, \u05D5\u05D0\u05E0\u05D9 \u05D0\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E4\u05E8\u05D8\u05D9\u05DD.',
    ar: '\u2713 \u0623\u062E\u0628\u0631\u062A {{1}} \u0623\u0646\u0643 \u0648\u0627\u0641\u0642\u062A. \u0643\u064A\u0641 \u062A\u0631\u064A\u062F \u062A\u0633\u0644\u064A\u0645 "{{2}}"\u061F \u064A\u0645\u0643\u0646\u0643 \u062A\u0631\u0643\u0647 \u0641\u064A \u0645\u0643\u0627\u0646 \u0645\u0627 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645\u060C \u0623\u0648 \u0623\u0646 \u062A\u0644\u062A\u0642\u064A\u0627\u060C \u0648\u0633\u0623\u0646\u0642\u0644 \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644.',
    es: '\u2713 {{1}} ya sabe que s\xED. \xBFC\xF3mo le das "{{2}}"? Puedes dejarlo en alg\xFAn sitio para que lo recoja, o pueden quedar, y yo le paso los detalles.',
    fr: "\u2713 {{1}} sait que c'est oui. Comment lui remettre \xAB {{2}} \xBB ? Vous pouvez le laisser quelque part, ou vous retrouver, et je transmets les d\xE9tails.",
    de: "\u2713 {{1}} wei\xDF, dass du einverstanden bist. Wie soll \u201E{{2}}\u201C \xFCbergeben werden? Du kannst es irgendwo zum Abholen hinterlegen, oder ihr trefft euch, und ich gebe alles weiter.",
    hi: '\u2713 {{1}} \u0915\u094B \u0906\u092A\u0915\u0940 \u0939\u093E\u0901 \u092A\u0924\u093E \u0939\u0948\u0964 "{{2}}" \u0915\u0948\u0938\u0947 \u0926\u0947\u0902\u0917\u0947? \u0906\u092A \u0909\u0938\u0947 \u0915\u0939\u0940\u0902 \u0930\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u0924\u093E\u0915\u093F \u0935\u0947 \u0932\u0947 \u091C\u093E\u090F\u0901, \u092F\u093E \u092E\u093F\u0932 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902, \u0914\u0930 \u092E\u0948\u0902 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u092A\u0939\u0941\u0901\u091A\u093E \u0926\u0942\u0901\u0917\u093E\u0964',
    pt: '\u2713 {{1}} j\xE1 sabe que \xE9 sim. Como entregar "{{2}}"? Voc\xEA pode deixar em algum lugar para retirada, ou voc\xEAs podem se encontrar, e eu passo os detalhes.',
    zh: "\u2713 {{1}} \u77E5\u9053\u4F60\u540C\u610F\u4E86\u3002\u300A{{2}}\u300B\u600E\u4E48\u4EA4\u7ED9\u5BF9\u65B9\uFF1F\u53EF\u4EE5\u653E\u5728\u67D0\u5904\u7B49\u5BF9\u65B9\u6765\u53D6\uFF0C\u4E5F\u53EF\u4EE5\u89C1\u9762\uFF0C\u6211\u6765\u8F6C\u8FBE\u3002"
  },
  // Before a yes to someone who only came through the lender's invite link (server/agent/know.js).
  know_them: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "request"],
    buttons: [
      ["know:yes:{{2}}", { en: "Yes, I know them", he: "\u05DB\u05DF, \u05D9\u05E9 \u05D4\u05D9\u05DB\u05E8\u05D5\u05EA", ar: "\u0646\u0639\u0645\u060C \u0623\u0639\u0631\u0641\u0647", es: "S\xED, nos conocemos", fr: "Oui, on se conna\xEEt", de: "Ja", hi: "\u0939\u093E\u0901", pt: "Sim, conhe\xE7o", zh: "\u8BA4\u8BC6" }],
      ["know:no:{{2}}", { en: "No, I don't", he: "\u05DC\u05D0", ar: "\u0644\u0627", es: "No", fr: "Non", de: "Nein", hi: "\u0928\u0939\u0940\u0902", pt: "N\xE3o", zh: "\u4E0D\u8BA4\u8BC6" }]
    ],
    en: "First, do you know {{1}}? They joined Shelf with your invite link. If not, you can ask for a deposit. Only you see your answer.",
    he: "\u05E8\u05D2\u05E2 \u05DC\u05E4\u05E0\u05D9 \u05E9\u05D0\u05E0\u05D9 \u05E2\u05D5\u05E0\u05D4: \u05D0\u05EA\u05DD \u05DE\u05DB\u05D9\u05E8\u05D9\u05DD \u05D0\u05EA {{1}}? \u05D4\u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA \u05DC-Shelf \u05D4\u05D9\u05D9\u05EA\u05D4 \u05D3\u05E8\u05DA \u05E7\u05D9\u05E9\u05D5\u05E8 \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E9\u05DC\u05DB\u05DD. \u05D0\u05DD \u05DC\u05D0, \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF. \u05E8\u05E7 \u05D0\u05EA\u05DD \u05E8\u05D5\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05EA\u05E9\u05D5\u05D1\u05D4.",
    ar: "\u0623\u0648\u0644\u064B\u0627\u060C \u0647\u0644 \u062A\u0639\u0631\u0641 {{1}}\u061F \u0643\u0627\u0646 \u0627\u0644\u0627\u0646\u0636\u0645\u0627\u0645 \u0625\u0644\u0649 Shelf \u0639\u0628\u0631 \u0631\u0627\u0628\u0637 \u062F\u0639\u0648\u062A\u0643. \u0625\u0646 \u0644\u0645 \u062A\u0643\u0646 \u0628\u064A\u0646\u0643\u0645\u0627 \u0645\u0639\u0631\u0641\u0629\u060C \u064A\u0645\u0643\u0646\u0643 \u0637\u0644\u0628 \u062A\u0623\u0645\u064A\u0646. \u0623\u0646\u062A \u0648\u062D\u062F\u0643 \u062A\u0631\u0649 \u0625\u062C\u0627\u0628\u062A\u0643.",
    es: "Antes, \xBFconoces a {{1}}? Se uni\xF3 a Shelf con tu enlace de invitaci\xF3n. Si no, puedes pedir un dep\xF3sito. Solo t\xFA ves tu respuesta.",
    fr: "D'abord, connaissez-vous {{1}} ? Cette personne a rejoint Shelf avec votre lien d'invitation. Sinon, vous pouvez demander une caution. Vous seul voyez votre r\xE9ponse.",
    de: "Vorher eine Frage: Kennst du {{1}}? Die Anmeldung bei Shelf kam \xFCber deinen Einladungslink. Falls nicht, kannst du um eine Kaution bitten. Nur du siehst deine Antwort.",
    hi: "\u092A\u0939\u0932\u0947 \u092C\u0924\u093E\u090F\u0901, \u0915\u094D\u092F\u093E \u0906\u092A {{1}} \u0915\u094B \u091C\u093E\u0928\u0924\u0947 \u0939\u0948\u0902? \u0935\u0947 \u0906\u092A\u0915\u0947 \u0906\u092E\u0902\u0924\u094D\u0930\u0923 \u0932\u093F\u0902\u0915 \u0938\u0947 Shelf \u092A\u0930 \u0906\u090F\u0964 \u0905\u0917\u0930 \u0928\u0939\u0940\u0902, \u0924\u094B \u0906\u092A \u091C\u092E\u093E\u0928\u0924 \u092E\u093E\u0901\u0917 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964 \u0906\u092A\u0915\u093E \u091C\u0935\u093E\u092C \u0938\u093F\u0930\u094D\u092B\u093C \u0906\u092A\u0915\u094B \u0926\u093F\u0916\u0924\u093E \u0939\u0948\u0964",
    pt: "Antes, voc\xEA conhece {{1}}? A pessoa entrou no Shelf com seu link de convite. Se n\xE3o, voc\xEA pode pedir uma cau\xE7\xE3o. S\xF3 voc\xEA v\xEA sua resposta.",
    zh: "\u5148\u95EE\u4E00\u4E0B\uFF0C\u4F60\u8BA4\u8BC6 {{1}} \u5417\uFF1F\u5BF9\u65B9\u662F\u901A\u8FC7\u4F60\u7684\u9080\u8BF7\u94FE\u63A5\u52A0\u5165 Shelf \u7684\u3002\u5982\u679C\u4E0D\u8BA4\u8BC6\uFF0C\u53EF\u4EE5\u8981\u6C42\u62BC\u91D1\u3002\u53EA\u6709\u4F60\u80FD\u770B\u5230\u4F60\u7684\u56DE\u7B54\u3002"
  },
  // After a no.
  lend_unknown: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "\u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF", ar: "\u0637\u0644\u0628 \u062A\u0623\u0645\u064A\u0646", es: "Pedir dep\xF3sito", fr: "Demander caution", de: "Kaution verlangen", hi: "\u091C\u092E\u093E\u0928\u0924 \u092E\u093E\u0901\u0917\u0947\u0902", pt: "Pedir cau\xE7\xE3o", zh: "\u8981\u6C42\u62BC\u91D1" }],
      ["know:anyway:{{3}}", { en: "Lend without one", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05DC \u05D1\u05DC\u05D9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF", ar: "\u0625\u0639\u0627\u0631\u0629 \u062F\u0648\u0646 \u062A\u0623\u0645\u064A\u0646", es: "Prestar sin \xE9l", fr: "Pr\xEAter sans caution", de: "Ohne Kaution", hi: "\u092C\u093F\u0928\u093E \u091C\u092E\u093E\u0928\u0924 \u0926\u0947\u0902", pt: "Emprestar sem", zh: "\u4E0D\u6536\u62BC\u91D1" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA", ar: "\u0631\u0641\u0636", es: "Rechazar", fr: "Refuser", de: "Ablehnen", hi: "\u092E\u0928\u093E \u0915\u0930\u0947\u0902", pt: "Recusar", zh: "\u62D2\u7EDD" }]
    ],
    en: `OK, that stays between us. You can ask {{1}} for a deposit on "{{2}}": they save a card, and it's charged only if the book never comes back. What should I do?`,
    he: '\u05D8\u05D5\u05D1, \u05D6\u05D4 \u05E0\u05E9\u05D0\u05E8 \u05D1\u05D9\u05E0\u05D9\u05E0\u05D5. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05DE-{{1}} \u05E2\u05DC "{{2}}": \u05E0\u05E9\u05DE\u05E8 \u05DB\u05E8\u05D8\u05D9\u05E1, \u05D5\u05D4\u05D5\u05D0 \u05DE\u05D7\u05D5\u05D9\u05D1 \u05E8\u05E7 \u05D0\u05DD \u05D4\u05E1\u05E4\u05E8 \u05DC\u05D0 \u05D7\u05D5\u05D6\u05E8. \u05DE\u05D4 \u05DC\u05E2\u05E9\u05D5\u05EA?',
    ar: '\u062D\u0633\u0646\u064B\u0627\u060C \u064A\u0628\u0642\u0649 \u0647\u0630\u0627 \u0628\u064A\u0646\u0646\u0627. \u064A\u0645\u0643\u0646\u0643 \u0637\u0644\u0628 \u062A\u0623\u0645\u064A\u0646 \u0645\u0646 {{1}} \u0639\u0644\u0649 "{{2}}": \u062A\u064F\u062D\u0641\u0638 \u0628\u0637\u0627\u0642\u0629\u060C \u0648\u0644\u0627 \u064A\u064F\u062E\u0635\u0645 \u0645\u0646\u0647\u0627 \u0625\u0644\u0627 \u0625\u0630\u0627 \u0644\u0645 \u064A\u0639\u064F\u062F \u0627\u0644\u0643\u062A\u0627\u0628 \u0623\u0628\u062F\u064B\u0627. \u0645\u0627\u0630\u0627 \u0623\u0641\u0639\u0644\u061F',
    es: 'De acuerdo, queda entre nosotros. Puedes pedirle a {{1}} un dep\xF3sito por "{{2}}": guarda una tarjeta y solo se le cobra si el libro nunca vuelve. \xBFQu\xE9 hago?',
    fr: "D'accord, cela reste entre nous. Vous pouvez demander \xE0 {{1}} une caution pour \xAB {{2}} \xBB : une carte est enregistr\xE9e, et d\xE9bit\xE9e seulement si le livre ne revient jamais. Que dois-je faire ?",
    de: "Gut, das bleibt unter uns. Du kannst {{1}} um eine Kaution f\xFCr \u201E{{2}}\u201C bitten: Es wird eine Karte hinterlegt und nur belastet, wenn das Buch nie zur\xFCckkommt. Was soll ich tun?",
    hi: '\u0920\u0940\u0915 \u0939\u0948, \u092F\u0939 \u0939\u092E\u093E\u0930\u0947 \u092C\u0940\u091A \u0930\u0939\u0947\u0917\u093E\u0964 \u0906\u092A {{1}} \u0938\u0947 "{{2}}" \u0915\u0947 \u0932\u093F\u090F \u091C\u092E\u093E\u0928\u0924 \u092E\u093E\u0901\u0917 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902: \u0935\u0947 \u090F\u0915 \u0915\u093E\u0930\u094D\u0921 \u0938\u0947\u0935 \u0915\u0930\u0924\u0947 \u0939\u0948\u0902, \u0914\u0930 \u092A\u0948\u0938\u093E \u0924\u092D\u0940 \u0915\u091F\u0924\u093E \u0939\u0948 \u091C\u092C \u0915\u093F\u0924\u093E\u092C \u0915\u092D\u0940 \u0935\u093E\u092A\u0938 \u0928 \u0906\u090F\u0964 \u0915\u094D\u092F\u093E \u0915\u0930\u0942\u0901?',
    pt: 'Certo, isso fica entre n\xF3s. Voc\xEA pode pedir a {{1}} uma cau\xE7\xE3o por "{{2}}": a pessoa salva um cart\xE3o, e ele s\xF3 \xE9 cobrado se o livro nunca voltar. O que eu fa\xE7o?',
    zh: "\u597D\u7684\uFF0C\u8FD9\u4EF6\u4E8B\u53EA\u6709\u6211\u4EEC\u77E5\u9053\u3002\u4F60\u53EF\u4EE5\u5C31\u300A{{2}}\u300B\u5411 {{1}} \u8981\u6C42\u62BC\u91D1\uFF1A\u5BF9\u65B9\u4FDD\u5B58\u4E00\u5F20\u94F6\u884C\u5361\uFF0C\u53EA\u6709\u4E66\u4E00\u76F4\u6CA1\u8FD8\u624D\u4F1A\u6263\u6B3E\u3002\u8981\u600E\u4E48\u505A\uFF1F"
  },
  // A yes to a reader nearby, who is asked for a deposit unless the lender takes it off (server/agent/know.js).
  lend_nearby: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["lend:deposit:{{3}}", { en: "Ask for a deposit", he: "\u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF", ar: "\u0637\u0644\u0628 \u062A\u0623\u0645\u064A\u0646", es: "Pedir dep\xF3sito", fr: "Demander caution", de: "Kaution verlangen", hi: "\u091C\u092E\u093E\u0928\u0924 \u092E\u093E\u0901\u0917\u0947\u0902", pt: "Pedir cau\xE7\xE3o", zh: "\u8981\u6C42\u62BC\u91D1" }],
      ["know:anyway:{{3}}", { en: "Lend without one", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05DC \u05D1\u05DC\u05D9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF", ar: "\u0625\u0639\u0627\u0631\u0629 \u062F\u0648\u0646 \u062A\u0623\u0645\u064A\u0646", es: "Prestar sin \xE9l", fr: "Pr\xEAter sans caution", de: "Ohne Kaution", hi: "\u092C\u093F\u0928\u093E \u091C\u092E\u093E\u0928\u0924 \u0926\u0947\u0902", pt: "Emprestar sem", zh: "\u4E0D\u6536\u62BC\u91D1" }],
      ["lend:reject:{{3}}", { en: "Decline", he: "\u05DC\u05D3\u05D7\u05D5\u05EA", ar: "\u0631\u0641\u0636", es: "Rechazar", fr: "Refuser", de: "Ablehnen", hi: "\u092E\u0928\u093E \u0915\u0930\u0947\u0902", pt: "Recusar", zh: "\u62D2\u7EDD" }]
    ],
    en: `{{1}} lives near you, and you aren't friends on Shelf, so I'd ask for a deposit on "{{2}}": they save a card, and it's charged only if the book never comes back. Shall I?`,
    he: '{{1}} \u05D2\u05E8 \u05D0\u05D5 \u05D2\u05E8\u05D4 \u05D1\u05E1\u05D1\u05D9\u05D1\u05D4 \u05E9\u05DC\u05DB\u05DD, \u05D5\u05D0\u05EA\u05DD \u05DC\u05D0 \u05D7\u05D1\u05E8\u05D9\u05DD \u05D1-Shelf, \u05D0\u05D6 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05D1\u05E7\u05E9 \u05E4\u05D9\u05E7\u05D3\u05D5\u05DF \u05E2\u05DC "{{2}}": \u05E0\u05E9\u05DE\u05E8 \u05DB\u05E8\u05D8\u05D9\u05E1, \u05D5\u05D4\u05D5\u05D0 \u05DE\u05D7\u05D5\u05D9\u05D1 \u05E8\u05E7 \u05D0\u05DD \u05D4\u05E1\u05E4\u05E8 \u05DC\u05D0 \u05D7\u05D5\u05D6\u05E8. \u05DC\u05D1\u05E7\u05E9?',
    ar: '{{1}} \u0645\u0646 \u0633\u0643\u0627\u0646 \u0645\u0646\u0637\u0642\u062A\u0643 \u0648\u0644\u0633\u062A\u0645\u0627 \u0635\u062F\u064A\u0642\u064A\u0646 \u0639\u0644\u0649 Shelf\u060C \u0644\u0630\u0627 \u0623\u0642\u062A\u0631\u062D \u0637\u0644\u0628 \u062A\u0623\u0645\u064A\u0646 \u0639\u0644\u0649 "{{2}}": \u062A\u064F\u062D\u0641\u0638 \u0628\u0637\u0627\u0642\u0629\u060C \u0648\u0644\u0627 \u064A\u064F\u062E\u0635\u0645 \u0645\u0646\u0647\u0627 \u0625\u0644\u0627 \u0625\u0630\u0627 \u0644\u0645 \u064A\u0639\u064F\u062F \u0627\u0644\u0643\u062A\u0627\u0628 \u0623\u0628\u062F\u064B\u0627. \u0647\u0644 \u0623\u0637\u0644\u0628\u0647\u061F',
    es: '{{1}} vive cerca de ti y no son amigos en Shelf, as\xED que yo pedir\xEDa un dep\xF3sito por "{{2}}": guarda una tarjeta y solo se le cobra si el libro nunca vuelve. \xBFLo pido?',
    fr: "{{1}} habite pr\xE8s de chez vous et vous n'\xEAtes pas amis sur Shelf : je demanderais donc une caution pour \xAB {{2}} \xBB. Une carte est enregistr\xE9e, et d\xE9bit\xE9e seulement si le livre ne revient jamais. Je la demande ?",
    de: "{{1}} wohnt in deiner N\xE4he, und ihr seid auf Shelf nicht befreundet. Ich w\xFCrde deshalb um eine Kaution f\xFCr \u201E{{2}}\u201C bitten: Es wird eine Karte hinterlegt und nur belastet, wenn das Buch nie zur\xFCckkommt. Soll ich?",
    hi: '{{1}} \u0906\u092A\u0915\u0947 \u0906\u0938\u092A\u093E\u0938 \u0930\u0939\u0924\u0947 \u0939\u0948\u0902 \u0914\u0930 Shelf \u092A\u0930 \u0906\u092A\u0915\u0947 \u0926\u094B\u0938\u094D\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948\u0902, \u0907\u0938\u0932\u093F\u090F \u092E\u0948\u0902 "{{2}}" \u0915\u0947 \u0932\u093F\u090F \u091C\u092E\u093E\u0928\u0924 \u092E\u093E\u0901\u0917\u0928\u0947 \u0915\u0940 \u0938\u0932\u093E\u0939 \u0926\u0942\u0901\u0917\u093E: \u0935\u0947 \u090F\u0915 \u0915\u093E\u0930\u094D\u0921 \u0938\u0947\u0935 \u0915\u0930\u0924\u0947 \u0939\u0948\u0902, \u0914\u0930 \u092A\u0948\u0938\u093E \u0924\u092D\u0940 \u0915\u091F\u0924\u093E \u0939\u0948 \u091C\u092C \u0915\u093F\u0924\u093E\u092C \u0915\u092D\u0940 \u0935\u093E\u092A\u0938 \u0928 \u0906\u090F\u0964 \u092E\u093E\u0901\u0917\u0942\u0901?',
    pt: '{{1}} mora perto de voc\xEA e voc\xEAs n\xE3o s\xE3o amigos no Shelf, ent\xE3o eu pediria uma cau\xE7\xE3o por "{{2}}": a pessoa salva um cart\xE3o, e ele s\xF3 \xE9 cobrado se o livro nunca voltar. Posso pedir?',
    zh: "{{1}} \u4F4F\u5728\u4F60\u9644\u8FD1\uFF0C\u4F60\u4EEC\u5728 Shelf \u4E0A\u8FD8\u4E0D\u662F\u597D\u53CB\uFF0C\u6240\u4EE5\u6211\u5EFA\u8BAE\u5C31\u300A{{2}}\u300B\u8981\u6C42\u62BC\u91D1\uFF1A\u5BF9\u65B9\u4FDD\u5B58\u4E00\u5F20\u94F6\u884C\u5361\uFF0C\u53EA\u6709\u4E66\u4E00\u76F4\u6CA1\u8FD8\u624D\u4F1A\u6263\u6B3E\u3002\u8981\u6211\u63D0\u51FA\u5417\uFF1F"
  },
  // The same as handover, for someone the lender doesn't know: meeting comes first.
  handover_unknown: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["hand:meet:{{3}}", { en: "Meet up", he: "\u05DC\u05D4\u05D9\u05E4\u05D2\u05E9", ar: "\u0646\u0644\u062A\u0642\u064A", es: "Quedar", fr: "Se retrouver", de: "Treffen", hi: "\u092E\u093F\u0932\u0915\u0930", pt: "Encontrar", zh: "\u89C1\u9762" }],
      ["hand:pickup:{{3}}", { en: "Leave for pickup", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3", ar: "\u0623\u062A\u0631\u0643\u0647 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645", es: "Dejarlo listo", fr: "Le d\xE9poser", de: "Zum Abholen", hi: "\u0915\u0939\u0940\u0902 \u0930\u0916 \u0926\u0942\u0901\u0917\u093E", pt: "Deixar para retirar", zh: "\u653E\u5728\u67D0\u5904\u81EA\u53D6" }],
      ["lend:handover:{{3}}", { en: "I handed it over", he: "\u05DE\u05E1\u05E8\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8", ar: "\u0633\u0644\u0651\u0645\u062A \u0627\u0644\u0643\u062A\u0627\u0628", es: "Ya lo entregu\xE9", fr: "Je l'ai remis", de: "Buch \xFCbergeben", hi: "\u0915\u093F\u0924\u093E\u092C \u0926\u0947 \u0926\u0940", pt: "J\xE1 entreguei", zh: "\u4E66\u5DF2\u4EA4\u7ED9\u5BF9\u65B9" }]
    ],
    en: `\u2713 {{1}} knows it's a yes. How should they get "{{2}}"? You can meet, or leave it somewhere for them to pick up, and I'll pass on the details.`,
    he: '\u2713 \u05D4\u05D5\u05D3\u05E2\u05EA\u05D9 \u05DC-{{1}} \u05E9\u05D0\u05D9\u05E9\u05E8\u05EA\u05DD. \u05D0\u05D9\u05DA \u05DC\u05DE\u05E1\u05D5\u05E8 \u05D0\u05EA "{{2}}"? \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05D9\u05E4\u05D2\u05E9, \u05D0\u05D5 \u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05DE\u05E7\u05D5\u05DD \u05E9\u05E0\u05D5\u05D7 \u05DC\u05D0\u05E1\u05D5\u05E3 \u05DE\u05DE\u05E0\u05D5, \u05D5\u05D0\u05E0\u05D9 \u05D0\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E4\u05E8\u05D8\u05D9\u05DD.',
    ar: '\u2713 \u0623\u062E\u0628\u0631\u062A {{1}} \u0623\u0646\u0643 \u0648\u0627\u0641\u0642\u062A. \u0643\u064A\u0641 \u062A\u0631\u064A\u062F \u062A\u0633\u0644\u064A\u0645 "{{2}}"\u061F \u064A\u0645\u0643\u0646 \u0623\u0646 \u062A\u0644\u062A\u0642\u064A\u0627\u060C \u0623\u0648 \u0623\u0646 \u062A\u062A\u0631\u0643\u0647 \u0641\u064A \u0645\u0643\u0627\u0646 \u0645\u0627 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645\u060C \u0648\u0633\u0623\u0646\u0642\u0644 \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644.',
    es: '\u2713 {{1}} ya sabe que s\xED. \xBFC\xF3mo le das "{{2}}"? Pueden quedar, o puedes dejarlo en alg\xFAn sitio para que lo recoja, y yo le paso los detalles.',
    fr: "\u2713 {{1}} sait que c'est oui. Comment lui remettre \xAB {{2}} \xBB ? Vous pouvez vous retrouver, ou le laisser quelque part, et je transmets les d\xE9tails.",
    de: "\u2713 {{1}} wei\xDF, dass du einverstanden bist. Wie soll \u201E{{2}}\u201C \xFCbergeben werden? Ihr k\xF6nnt euch treffen, oder du hinterlegst es irgendwo zum Abholen, und ich gebe alles weiter.",
    hi: '\u2713 {{1}} \u0915\u094B \u0906\u092A\u0915\u0940 \u0939\u093E\u0901 \u092A\u0924\u093E \u0939\u0948\u0964 "{{2}}" \u0915\u0948\u0938\u0947 \u0926\u0947\u0902\u0917\u0947? \u0906\u092A \u092E\u093F\u0932 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902, \u092F\u093E \u0909\u0938\u0947 \u0915\u0939\u0940\u0902 \u0930\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u0924\u093E\u0915\u093F \u0935\u0947 \u0932\u0947 \u091C\u093E\u090F\u0901, \u0914\u0930 \u092E\u0948\u0902 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u092A\u0939\u0941\u0901\u091A\u093E \u0926\u0942\u0901\u0917\u093E\u0964',
    pt: '\u2713 {{1}} j\xE1 sabe que \xE9 sim. Como entregar "{{2}}"? Voc\xEAs podem se encontrar, ou voc\xEA pode deixar em algum lugar para retirada, e eu passo os detalhes.',
    zh: "\u2713 {{1}} \u77E5\u9053\u4F60\u540C\u610F\u4E86\u3002\u300A{{2}}\u300B\u600E\u4E48\u4EA4\u7ED9\u5BF9\u65B9\uFF1F\u53EF\u4EE5\u89C1\u9762\uFF0C\u4E5F\u53EF\u4EE5\u653E\u5728\u67D0\u5904\u7B49\u5BF9\u65B9\u6765\u53D6\uFF0C\u6211\u6765\u8F6C\u8FBE\u3002"
  },
  // The same question when they have more than one book waiting, about the latest.
  handover_latest: {
    version: 1,
    sessionOnly: true,
    samples: ["Noa Levi", "Piranesi", "request"],
    buttons: [
      ["hand:pickup:{{3}}", { en: "Leave for pickup", he: "\u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3", ar: "\u0623\u062A\u0631\u0643\u0647 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645", es: "Dejarlo listo", fr: "Le d\xE9poser", de: "Zum Abholen", hi: "\u0915\u0939\u0940\u0902 \u0930\u0916 \u0926\u0942\u0901\u0917\u093E", pt: "Deixar para retirar", zh: "\u653E\u5728\u67D0\u5904\u81EA\u53D6" }],
      ["hand:meet:{{3}}", { en: "Meet up", he: "\u05DC\u05D4\u05D9\u05E4\u05D2\u05E9", ar: "\u0646\u0644\u062A\u0642\u064A", es: "Quedar", fr: "Se retrouver", de: "Treffen", hi: "\u092E\u093F\u0932\u0915\u0930", pt: "Encontrar", zh: "\u89C1\u9762" }],
      ["lend:handover:{{3}}", { en: "I handed it over", he: "\u05DE\u05E1\u05E8\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8", ar: "\u0633\u0644\u0651\u0645\u062A \u0627\u0644\u0643\u062A\u0627\u0628", es: "Ya lo entregu\xE9", fr: "Je l'ai remis", de: "Buch \xFCbergeben", hi: "\u0915\u093F\u0924\u093E\u092C \u0926\u0947 \u0926\u0940", pt: "J\xE1 entreguei", zh: "\u4E66\u5DF2\u4EA4\u7ED9\u5BF9\u65B9" }]
    ],
    en: `How should {{1}} get "{{2}}"? You can leave it somewhere for them to pick up, or meet, and I'll pass on the details. If you meant another book, tell me which.`,
    he: '\u05D0\u05D9\u05DA \u05DC\u05DE\u05E1\u05D5\u05E8 \u05DC-{{1}} \u05D0\u05EA "{{2}}"? \u05D0\u05E4\u05E9\u05E8 \u05DC\u05D4\u05E9\u05D0\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8 \u05D1\u05DE\u05E7\u05D5\u05DD \u05E9\u05E0\u05D5\u05D7 \u05DC\u05D0\u05E1\u05D5\u05E3 \u05DE\u05DE\u05E0\u05D5, \u05D0\u05D5 \u05DC\u05D4\u05D9\u05E4\u05D2\u05E9, \u05D5\u05D0\u05E0\u05D9 \u05D0\u05E2\u05D1\u05D9\u05E8 \u05D0\u05EA \u05D4\u05E4\u05E8\u05D8\u05D9\u05DD. \u05D4\u05EA\u05DB\u05D5\u05D5\u05E0\u05EA\u05DD \u05DC\u05E1\u05E4\u05E8 \u05D0\u05D7\u05E8? \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D0\u05D9\u05D6\u05D4.',
    ar: '\u0643\u064A\u0641 \u062A\u0631\u064A\u062F \u062A\u0633\u0644\u064A\u0645 "{{2}}" \u0625\u0644\u0649 {{1}}\u061F \u064A\u0645\u0643\u0646\u0643 \u062A\u0631\u0643\u0647 \u0641\u064A \u0645\u0643\u0627\u0646 \u0645\u0627 \u0644\u0644\u0627\u0633\u062A\u0644\u0627\u0645\u060C \u0623\u0648 \u0623\u0646 \u062A\u0644\u062A\u0642\u064A\u0627\u060C \u0648\u0633\u0623\u0646\u0642\u0644 \u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644. \u0625\u0646 \u0643\u0646\u062A \u062A\u0642\u0635\u062F \u0643\u062A\u0627\u0628\u064B\u0627 \u0622\u062E\u0631\u060C \u0641\u0623\u062E\u0628\u0631\u0646\u064A \u0623\u064A \u0643\u062A\u0627\u0628.',
    es: '\xBFC\xF3mo le das "{{2}}" a {{1}}? Puedes dejarlo en alg\xFAn sitio para que lo recoja, o pueden quedar, y yo le paso los detalles. Si hablabas de otro libro, dime cu\xE1l.',
    fr: "Comment remettre \xAB {{2}} \xBB \xE0 {{1}} ? Vous pouvez le laisser quelque part, ou vous retrouver, et je transmets les d\xE9tails. Si vous parliez d'un autre livre, dites-moi lequel.",
    de: "Wie soll {{1}} \u201E{{2}}\u201C bekommen? Du kannst es irgendwo zum Abholen hinterlegen, oder ihr trefft euch, und ich gebe alles weiter. Falls du ein anderes Buch meinst, sag mir welches.",
    hi: '{{1}} \u0915\u094B "{{2}}" \u0915\u0948\u0938\u0947 \u0926\u0947\u0902\u0917\u0947? \u0906\u092A \u0909\u0938\u0947 \u0915\u0939\u0940\u0902 \u0930\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u0924\u093E\u0915\u093F \u0935\u0947 \u0932\u0947 \u091C\u093E\u090F\u0901, \u092F\u093E \u092E\u093F\u0932 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902, \u0914\u0930 \u092E\u0948\u0902 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u092A\u0939\u0941\u0901\u091A\u093E \u0926\u0942\u0901\u0917\u093E\u0964 \u0905\u0917\u0930 \u0906\u092A \u0915\u093F\u0938\u0940 \u0914\u0930 \u0915\u093F\u0924\u093E\u092C \u0915\u0940 \u092C\u093E\u0924 \u0915\u0930 \u0930\u0939\u0947 \u0925\u0947, \u0924\u094B \u092C\u0924\u093E\u090F\u0901 \u0915\u094C\u0928 \u0938\u0940\u0964',
    pt: 'Como entregar "{{2}}" para {{1}}? Voc\xEA pode deixar em algum lugar para retirada, ou voc\xEAs podem se encontrar, e eu passo os detalhes. Se for outro livro, me diga qual.',
    zh: "\u300A{{2}}\u300B\u600E\u4E48\u4EA4\u7ED9 {{1}}\uFF1F\u53EF\u4EE5\u653E\u5728\u67D0\u5904\u7B49\u5BF9\u65B9\u6765\u53D6\uFF0C\u4E5F\u53EF\u4EE5\u89C1\u9762\uFF0C\u6211\u6765\u8F6C\u8FBE\u3002\u5982\u679C\u4F60\u8BF4\u7684\u662F\u53E6\u4E00\u672C\u4E66\uFF0C\u8BF7\u544A\u8BC9\u6211\u662F\u54EA\u672C\u3002"
  },
  // {{3}} is what the other person wrote (functions/shared/handover.ts).
  handover_pickup: {
    version: 1,
    sessionOnly: true,
    long: [3],
    samples: ["Noa Levi", "Piranesi", "12 Garden Street, on the shelf by the front door. The building code is 1234", "request"],
    buttons: [["hand:got:{{4}}", { en: "I picked it up", he: "\u05D0\u05E1\u05E4\u05EA\u05D9 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8", ar: "\u0627\u0633\u062A\u0644\u0645\u062A \u0627\u0644\u0643\u062A\u0627\u0628", es: "Ya lo recog\xED", fr: "Je l'ai r\xE9cup\xE9r\xE9", de: "Ich habe es", hi: "\u0915\u093F\u0924\u093E\u092C \u0932\u0947 \u0932\u0940", pt: "J\xE1 peguei", zh: "\u6211\u53D6\u5230\u4E86" }]],
    en: '\u{1F4DA} {{1}} left "{{2}}" for you to pick up:\n\n{{3}}\n\nTap below once you have it.',
    he: '\u{1F4DA} \u05D4\u05E1\u05E4\u05E8 "{{2}}" \u05DE-{{1}} \u05DE\u05D7\u05DB\u05D4 \u05DC\u05DB\u05DD \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3:\n\n{{3}}\n\n\u05D0\u05D7\u05E8\u05D9 \u05E9\u05EA\u05D0\u05E1\u05E4\u05D5 \u05D0\u05D5\u05EA\u05D5, \u05DC\u05D7\u05E6\u05D5 \u05DB\u05D0\u05DF.',
    ar: '\u{1F4DA} \u062A\u0631\u0643 {{1}} \u0643\u062A\u0627\u0628 "{{2}}" \u0644\u062A\u0633\u062A\u0644\u0645\u0647:\n\n{{3}}\n\n\u0627\u0636\u063A\u0637 \u0623\u062F\u0646\u0627\u0647 \u0628\u0639\u062F \u0627\u0633\u062A\u0644\u0627\u0645\u0647.',
    es: '\u{1F4DA} {{1}} dej\xF3 "{{2}}" para que lo recojas:\n\n{{3}}\n\nToca abajo cuando lo tengas.',
    fr: "\u{1F4DA} {{1}} vous a laiss\xE9 \xAB {{2}} \xBB :\n\n{{3}}\n\nTouchez ci-dessous une fois que vous l'avez.",
    de: "\u{1F4DA} {{1}} hat \u201E{{2}}\u201C f\xFCr dich zum Abholen hinterlegt:\n\n{{3}}\n\nTipp unten, sobald du es hast.",
    hi: '\u{1F4DA} {{1}} \u0928\u0947 "{{2}}" \u0906\u092A\u0915\u0947 \u0932\u093F\u090F \u0930\u0916\u0940 \u0939\u0948:\n\n{{3}}\n\n\u0915\u093F\u0924\u093E\u092C \u092E\u093F\u0932 \u091C\u093E\u0928\u0947 \u092A\u0930 \u0928\u0940\u091A\u0947 \u091F\u0948\u092A \u0915\u0930\u0947\u0902\u0964',
    pt: '\u{1F4DA} {{1}} deixou "{{2}}" para voc\xEA retirar:\n\n{{3}}\n\nToque abaixo quando estiver com ele.',
    zh: "\u{1F4DA} {{1}} \u628A\u300A{{2}}\u300B\u7559\u7ED9\u4F60\u81EA\u53D6\uFF1A\n\n{{3}}\n\n\u62FF\u5230\u540E\u8BF7\u70B9\u4E0B\u9762\u7684\u6309\u94AE\u3002"
  },
  handover_meet: {
    version: 1,
    sessionOnly: true,
    long: [3],
    samples: ["Noa Levi", "Piranesi", "Sunday at 6, at the caf\xE9 on the corner", "request"],
    buttons: [
      ["hand:ok:{{4}}", { en: "That works", he: "\u05DE\u05EA\u05D0\u05D9\u05DD \u05DC\u05D9", ar: "\u064A\u0646\u0627\u0633\u0628\u0646\u064A", es: "Me va bien", fr: "\xC7a me va", de: "Passt mir", hi: "\u0920\u0940\u0915 \u0939\u0948", pt: "Para mim d\xE1", zh: "\u53EF\u4EE5" }],
      ["hand:other:{{4}}", { en: "Suggest another", he: "\u05DC\u05D4\u05E6\u05D9\u05E2 \u05DE\u05E9\u05D4\u05D5 \u05D0\u05D7\u05E8", ar: "\u0627\u0642\u062A\u0631\u0627\u062D \u0622\u062E\u0631", es: "Proponer otro", fr: "Proposer autre chose", de: "Anderer Vorschlag", hi: "\u0915\u0941\u091B \u0914\u0930 \u0938\u0941\u091D\u093E\u090F\u0901", pt: "Sugerir outro", zh: "\u6362\u4E2A\u65F6\u95F4\u5730\u70B9" }]
    ],
    en: '\u{1F4DA} {{1}} suggests this for handing over "{{2}}":\n\n{{3}}\n\nDoes that work for you?',
    he: '\u{1F4DA} \u05D4\u05E6\u05E2\u05D4 \u05DE-{{1}} \u05DC\u05DE\u05E1\u05D9\u05E8\u05EA \u05D4\u05E1\u05E4\u05E8 "{{2}}":\n\n{{3}}\n\n\u05DE\u05EA\u05D0\u05D9\u05DD \u05DC\u05DB\u05DD?',
    ar: '\u{1F4DA} \u064A\u0642\u062A\u0631\u062D {{1}} \u0647\u0630\u0627 \u0644\u062A\u0633\u0644\u064A\u0645 "{{2}}":\n\n{{3}}\n\n\u0647\u0644 \u064A\u0646\u0627\u0633\u0628\u0643\u061F',
    es: '\u{1F4DA} {{1}} propone esto para la entrega de "{{2}}":\n\n{{3}}\n\n\xBFTe va bien?',
    fr: "\u{1F4DA} {{1}} propose ceci pour la remise de \xAB {{2}} \xBB :\n\n{{3}}\n\nCela vous convient ?",
    de: "\u{1F4DA} {{1}} schl\xE4gt f\xFCr die \xDCbergabe von \u201E{{2}}\u201C vor:\n\n{{3}}\n\nPasst dir das?",
    hi: '\u{1F4DA} "{{2}}" \u0926\u0947\u0928\u0947-\u0932\u0947\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F {{1}} \u0915\u093E \u0938\u0941\u091D\u093E\u0935:\n\n{{3}}\n\n\u0915\u094D\u092F\u093E \u092F\u0939 \u0906\u092A\u0915\u0947 \u0932\u093F\u090F \u0920\u0940\u0915 \u0939\u0948?',
    pt: '\u{1F4DA} {{1}} sugere isto para a entrega de "{{2}}":\n\n{{3}}\n\nFunciona para voc\xEA?',
    zh: "\u{1F4DA} \u5173\u4E8E\u300A{{2}}\u300B\u7684\u4EA4\u63A5\uFF0C{{1}} \u5EFA\u8BAE\uFF1A\n\n{{3}}\n\n\u8FD9\u6837\u53EF\u4EE5\u5417\uFF1F"
  }
};
const LANGS = ["en", "he"];
const META_LANG = { pt: "pt_BR", zh: "zh_CN" };
const templateName = (kind, lang) => `shelf_${kind}_${lang}_v${TEMPLATES[kind].version}`;
const INTRO = /^(?:Hi, it's Dewey from Shelf|היי, כאן דיואי מ-Shelf)\. /;
const chatBody = (kind, lang) => TEMPLATES[kind][lang].replace(INTRO, "");
const chatName = (kind, lang) => `${templateName(kind, lang)}_chat`;
function templateContent(kind, lang, { chat = false } = {}) {
  const d = TEMPLATES[kind];
  const page = (Deno.env.get("APP_URL") || "https://shelf.is").replace(/^https?:\/\//, "") + "/privacy";
  const body = (chat ? chatBody(kind, lang) : d[lang]).replace("{page}", page);
  return {
    friendly_name: chat ? chatName(kind, lang) : templateName(kind, lang),
    language: META_LANG[lang] || lang,
    variables: Object.fromEntries(d.samples.map((s, i) => [String(i + 1), s])),
    types: d.buttons ? { "twilio/quick-reply": { body, actions: d.buttons.map(([id, title]) => ({ type: "QUICK_REPLY", title: title[lang], id })) } } : { "twilio/text": { body } }
  };
}
function templateReply(kind, lang, values) {
  const d = TEMPLATES[kind];
  const fill = (s) => s.replace(/\{\{(\d+)\}\}/g, (_, n) => String(values[n - 1] ?? ""));
  const to = d[lang] ? lang : "en";
  return { text: fill(d[to]), buttons: d.buttons.map(([id, title]) => ({ id: fill(id), title: title[to] })), template: { kind, values, lang: to } };
}
export {
  LANGS,
  TEMPLATES,
  chatBody,
  chatName,
  templateContent,
  templateName,
  templateReply
};
