// Dewey's warm lines, shared by whatever he answers. A different one each time, from `turn`.
import { minutesIn, sureZone } from '../shared/nudges.js';
import { say, sayN } from './lang.js';

const at = (list, turn) => list[Math.abs(turn || 0) % list.length];

const CHEERS = [
  (lang) => [say(lang, 'Nice job!'), '🎉'],
  (lang) => [say(lang, 'Way to go!'), '👏'],
  (lang) => [say(lang, 'Look at you go!'), '💪'],
  (lang) => [say(lang, 'Well done!'), '🙌'],
  (lang) => [say(lang, "You're on a roll!"), '✨'],
  (lang) => [say(lang, 'Love it!'), '📚'],
];
// "Nice job! 7 more pages 🎉"
export function cheer(turn, gained, lang) {
  const [words, emoji] = at(CHEERS, turn)(lang);
  return `${words} ${sayN(lang, gained, '{count} more page', '{count} more pages')} ${emoji}`;
}

const DAY = [
  (lang) => say(lang, "That's great, keep reading 🐛📚"),
  (lang) => say(lang, 'Enjoy the next pages 🐛📖'),
  (lang) => say(lang, 'Happy reading 🐛📚'),
];
const NIGHT = [
  (lang) => say(lang, 'Sleep well, see you tomorrow 🌙'),
  (lang) => say(lang, 'Good night, see you tomorrow 🌙📚'),
];
// The last words of a reply. Good night only where we know what time it is for them.
export function seeOff(user, turn, now = new Date()) {
  const zone = sureZone(user);
  const hour = zone ? minutesIn(zone, now) / 60 : 12;
  return at(hour >= 21 || hour < 4 ? NIGHT : DAY, turn)(user.lang);
}
