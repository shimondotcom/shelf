// The number Dewey had until December 2026. It still takes messages, in another Twilio account
// whose token we don't keep, so they can't be verified and are never read any further: whoever
// writes there only hears where he is now, with their own words typed into the new chat.
import { deweyNumber } from '../shared/whatsapp.js';
import { detectLang, say } from './lang.js';

const OLD_NUMBERS = ['16206478408'];

// The answer to a message to an old number, or null when it was sent to the current one.
export function movedReply({ to, text = '', payload = '' }) {
  const number = String(to || '').replace(/\D/g, '');
  if (!OLD_NUMBERS.includes(number) || number === deweyNumber()) return null;
  const lang = detectLang(text) || 'en';
  // A tapped button's words mean nothing without the message it was on.
  const words = !payload && text.trim() && text.length <= 300 ? text.trim() : 'Hi Dewey';
  return say(lang, "I've moved to a new number 📚 Tap this and press send, and we'll carry on there: {link}", { link: `https://wa.me/${deweyNumber()}?text=${encodeURIComponent(words)}` });
}
