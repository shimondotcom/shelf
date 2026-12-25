// "Sign in to Shelf", the message the website's WhatsApp button types in. Answered before
// the conversation, so the codes and links in it are never recorded.
import { answerRequest, readRequest } from '../signIn.js';
import { signInLink } from './identity.js';
import { chooseLang, say } from './lang.js';
import { toEnglish } from './words.js';

const APP_URL = process.env.APP_URL || 'https://shelf.is';
const SIGN_IN = /^(?:sign (?:me )?in to shelf|התחברות ל-?shelf)[\s.!:]*$/i;

// -> { request, words } or null. request: the computer's code, or null for a phone.
export function readSignIn(text) {
  const request = readRequest(text);
  // The code is in Latin letters, so it says nothing about their language.
  const words = String(text || '').replace(/LOGIN-\w+/gi, '').replace(/[\s:：]+$/, '').trim();
  if (request) return { request, words };
  return SIGN_IN.test(toEnglish(words)?.text || words) ? { request: null, words } : null;
}

const deps = { answerRequest, signInLink };

export async function answerSignIn({ user, isNew, signIn }, { answerRequest, signInLink } = deps) {
  const lang = toEnglish(signIn.words)?.lang || chooseLang(signIn.words, user.agent_state || {}, user);
  try {
    if (signIn.request) {
      const code = await answerRequest({ request: signIn.request, user, isNew });
      if (!code) return say(lang, 'That code has expired. Get a new one at {url}', { url: `${APP_URL}/login` });
      return [
        say(lang, "Your Shelf code is {code}. Type it on the screen where you're signing in. It works for 10 minutes.", { code }),
        say(lang, "Whoever types this code gets into your account, so never give it to anyone, even someone who says they're from Shelf. Not signing in to shelf.is right now? Ignore this message."),
      ].join('\n\n');
    }
    const link = say(lang, "Here's your shelf on the web (the link signs you in, so don't share it): {url}", { url: await signInLink(user) });
    if (!isNew) return link;
    // Someone with a Google or email account would otherwise not notice this is a second one.
    return [
      say(lang, "Hi, I'm Dewey 🤓, Shelf's librarian. This number is new here, so I made it a new shelf."),
      link,
      say(lang, 'Already use Shelf with Google or email? Sign in that way instead at {url}, and your number joins that shelf.', { url: `${APP_URL}/connect-whatsapp?again=1` }),
    ].join('\n\n');
  } catch (e) {
    console.error('agent sign-in', e);
    return say(lang, 'Sorry, something went wrong on my end. Try that again in a minute.');
  }
}
