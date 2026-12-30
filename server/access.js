// Functions that must never be called from a browser. They don't check the caller
// themselves, so only cron, the DB hook and other server functions can run them.
export const INTERNAL_ONLY = new Set([
  'notifyWaitlist', 'sendDueSoonReminders', 'sendDueTodayReminders',
  'sendGuestLoanInvite', 'sendLateReminders',
  'sendLoanConfirmations', 'sendNewBooksNotification', 'sendOverdueReminders', 'sendTemplatedEmail',
  'sendWeeklyDigest', 'sendDeweyReport', 'chargeDeposits', 'sendWishAlerts',
  'sendReadingNudges', 'sendReadingWeek', 'sendAfterShabbat', 'sendRequestReminders', 'sendHandoverChecks', 'sendRatingAsks', 'sendGroupJoins', 'sendAdminUpdates', 'sendIdeaAsks', 'sendBookcaseAsks', 'sendVideoLink', 'sendCoverAsks', 'sendBookFix', 'fillBookDetails', 'fillBookPrices', 'findAreaOutlines', 'sendShelfInviteEmail', 'notifyWaitlistNext', 'extractBooksFromShelf',
  '_entityHook',
]);

// While Shelf is invite-only, the functions someone on the waitlist can use as themselves
// (server/client.js). For every other one they count as signed out.
export const WAITLIST_CAN = new Set([
  'checkInvite', 'joinLendingGroup', 'getWhatsAppLink', 'startWhatsAppLink', 'disconnectWhatsApp', '_deleteMe',
]);

// Scheduled jobs -> Vercel cron (schedules in vercel.json)
export const CRON_JOBS = {
  'due-soon': 'sendDueSoonReminders',
  'late': 'sendLateReminders',
  'due-today': 'sendDueTodayReminders',
  'overdue': 'sendOverdueReminders',
  'weekly-digest': 'sendWeeklyDigest',
  'dewey-report': 'sendDeweyReport',
  'deposits': 'chargeDeposits',
  'wishes': 'sendWishAlerts',
  'request-reminders': 'sendRequestReminders',
  'handover-checks': 'sendHandoverChecks',
  'rating-asks': 'sendRatingAsks',
  'group-joins': 'sendGroupJoins',
  'admin-updates': 'sendAdminUpdates',
  'idea-asks': 'sendIdeaAsks',
  'bookcase-asks': 'sendBookcaseAsks',
  'video-link': 'sendVideoLink',
  'cover-asks': 'sendCoverAsks',
  'book-fix': 'sendBookFix',
  'book-details': 'fillBookDetails',
  'book-prices': 'fillBookPrices',
  'area-outlines': 'findAreaOutlines',
  'reading-nudges': 'sendReadingNudges',
  'reading-week': 'sendReadingWeek',
  'after-shabbat': 'sendAfterShabbat',
};
