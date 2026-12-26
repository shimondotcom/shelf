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
  // Told to a group's admins (sendGroupJoins). {{1}} is one name or several.
  group_joined: {
    version: 1,
    samples: ["Noa Levi and Sam Cohen", "Tuesday Book Club"],
    en: `Hi, it's Dewey from Shelf. {{1}} joined your group "{{2}}". You can see all its members on the group's page on Shelf.`,
    he: '\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA \u05D7\u05D3\u05E9\u05D4 \u05DC\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E9\u05DC\u05DB\u05DD "{{2}}": {{1}}. \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05EA \u05DB\u05DC \u05D4\u05D7\u05D1\u05E8\u05D9\u05DD \u05D1\u05D3\u05E3 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05D1\u05D0\u05EA\u05E8.'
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
  let_in: {
    version: 1,
    samples: [],
    en: "Hi, it's Dewey from Shelf. There's room for you now, so you're off the waitlist and your shelf is ready. What book are you reading? Text me the title or a photo.",
    he: "\u05D4\u05D9\u05D9, \u05DB\u05D0\u05DF \u05D3\u05D9\u05D5\u05D0\u05D9 \u05DE-Shelf. \u05D4\u05EA\u05E4\u05E0\u05D4 \u05DC\u05DB\u05DD \u05DE\u05E7\u05D5\u05DD, \u05D0\u05D6 \u05D9\u05E6\u05D0\u05EA\u05DD \u05DE\u05E8\u05E9\u05D9\u05DE\u05EA \u05D4\u05D4\u05DE\u05EA\u05E0\u05D4 \u05D5\u05D4\u05DE\u05D3\u05E3 \u05E9\u05DC\u05DB\u05DD \u05DE\u05D5\u05DB\u05DF. \u05D0\u05D9\u05D6\u05D4 \u05E1\u05E4\u05E8 \u05D0\u05EA\u05DD \u05E7\u05D5\u05E8\u05D0\u05D9\u05DD? \u05DB\u05EA\u05D1\u05D5 \u05DC\u05D9 \u05D0\u05EA \u05D4\u05E9\u05DD \u05D0\u05D5 \u05E9\u05DC\u05D7\u05D5 \u05EA\u05DE\u05D5\u05E0\u05D4."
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
export {
  LANGS,
  TEMPLATES,
  chatBody,
  chatName,
  templateContent,
  templateName
};
