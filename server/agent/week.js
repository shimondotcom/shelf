// "How much did I read this week?": the last 7 days (weekOf in functions/shared/reading.ts), beside
// the 7 before them. reading.js answers it, and sendReadingWeek sends it to people who said yes.
import { say, sayN } from './lang.js';

export function weekLines(week, streak, lang) {
  const { pages, days, books, before } = week;
  const more = before ? pages - before.pages : 0;
  return [
    `📊 ${say(lang, 'Your last 7 days:')} ${[
      sayN(lang, pages, '{count} page', '{count} pages'),
      sayN(lang, days, '{count} day', '{count} days'),
      sayN(lang, books, '{count} book', '{count} books'),
    ].join(' · ')}`,
    // Less than the week before is only said as a number.
    before && (more > 0 ? `${sayN(lang, more, "That's {count} page more than the week before!", "That's {count} pages more than the week before!")} 👏`
      : sayN(lang, before.pages, 'The week before: {count} page.', 'The week before: {count} pages.')),
    // A first page is only where they start from.
    !pages && say(lang, "I count from the first page you tell me, so keep them coming."),
    streak > 1 && say(lang, '🔥 {count} days in a row.', { count: streak }),
  ].filter(Boolean).join('\n');
}
