// The names in Dewey's message to a group's admins (sendGroupJoins), short enough for the
// WhatsApp template: "Noa, Dana, Omer and 2 more".
import { say } from './lang.js';

const SHOWN = 3;
const short = (name) => (name.length > 40 ? `${name.slice(0, 39).trim()}…` : name);

export function joinedList(names, lang) {
  const shown = names.slice(0, SHOWN).map((n) => short(say(lang, n)));
  const more = names.length - shown.length;
  return more > 0
    ? `${shown.join(', ')} ${say(lang, 'and {count} more', { count: more })}`
    : new Intl.ListFormat(lang, { type: 'conjunction' }).format(shown);
}
