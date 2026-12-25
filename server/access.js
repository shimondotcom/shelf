// Functions that must never be called from a browser. They don't check the caller
// themselves, so only cron, the DB hook and other server functions can run them.
export const INTERNAL_ONLY = new Set([
  'checkPersonalBookStatus', 'notifyWaitlist', 'sendDueSoonReminders', 'sendDueTodayReminders',
  'sendFewFriendsNudge', 'sendFriendsReminder', 'sendGuestLoanInvite', 'sendLateReminders',
  'sendLoanConfirmations', 'sendNewBooksNotification', 'sendOverdueReminders', 'sendTemplatedEmail',
  'sendWeeklyDigest', 'sendDeweyFirstBooks', 'sendDeweyReport', 'chargeDeposits', 'sendWishAlerts',
  'sendReadingNudges', 'sendReadingWeek', 'sendAfterShabbat', 'sendRequestReminders', 'sendGroupJoins', 'sendShelfInviteEmail', 'notifyWaitlistNext', 'extractBooksFromShelf',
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
  'friends-reminder': 'sendFriendsReminder',
  'reading-checkin': 'checkPersonalBookStatus',
  'add-friends-nudge': 'sendFewFriendsNudge',
  'overdue': 'sendOverdueReminders',
  'weekly-digest': 'sendWeeklyDigest',
  'dewey-first-books': 'sendDeweyFirstBooks',
  'dewey-report': 'sendDeweyReport',
  'deposits': 'chargeDeposits',
  'wishes': 'sendWishAlerts',
  'request-reminders': 'sendRequestReminders',
  'group-joins': 'sendGroupJoins',
  'reading-nudges': 'sendReadingNudges',
  'reading-week': 'sendReadingWeek',
  'after-shabbat': 'sendAfterShabbat',
};
