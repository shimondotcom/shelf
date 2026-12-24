// What Dewey keeps to get better: one row per message with what it led to
// ("find_none", "unclear", "photo"…). The words themselves are kept in only two cases,
// the ones worth fixing: messages he didn't understand, and titles nobody had. Phone
// numbers, emails and links are taken out first. Rows are deleted after 90 days by the
// weekly report (functions/sendDeweyReport.ts), or when the person deletes their account.
export const KEEPS_TEXT = new Set(['unclear', 'find_none']);

export function scrub(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\+?\d(?:[\s().-]*\d){6,}/g, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

export const learnRow = (user, { kind, text }) => ({
  user_email: String(user.email).toLowerCase(),
  kind,
  lang: user.lang || null,
  ...(KEEPS_TEXT.has(kind) && text ? { said: scrub(text) } : {}),
});
