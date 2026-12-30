// People who don't know anyone on Shelf, and sharing with readers nearby (functions/shared/nearby.ts;
// Shimon, 30 December 2026: "it might as well just be open, just like listing your house on Airbnb").
// Anyone can borrow from readers around them who chose to share. Dewey shares someone's own books
// only after they say yes, and never says who lives where: owners are initials until they say yes.
//
// state.knows_nobody: they said so, so he doesn't bring up inviting friends by himself (inviteNudge)
// state.near_ask:     he asked whether to share their books nearby, and only the next message answers
// state.near_asked:   he did once, so he doesn't bring it up by himself again
// state.map_shown:    they got the picture of the map
//
// New people meet the map first (Shimon, 30 December 2026: "showing them the map and showing what this looks
// like"): mapWelcome, then theMap once they've said where they are. Nothing goes on it without a clear yes; a
// photo sent then only adds books, and he asks again (nearNudge).
//
// deps:
//   nearbyState(user)      -> { share: true | false | null, area }
//   shareNearby(user, on)  -> { share, area, town: only a town } | { needs_area: true }
//   availableBooks(user)   -> what they can borrow, `source: 'nearby'` from readers nearby
//   myPlace(user)          -> { lat, lng } of their neighborhood or town, or null
import { metersBetween } from '../../src/lib/bookcases.js';
import { say, sayN } from './lang.js';
import { askForPhoto, askingTitle } from './addBook.js';
import { NO, YES } from './tasks.js';

const AROUND = 20000; // metres
const NEW_FOR = 30 * 24 * 60 * 60 * 1000;
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// Only the plain ones: the model reads the rest ("find_readers" in interpret.js).
export const KNOWS_NOBODY = /\bi (?:really )?(?:don['’]?t|do not) (?:really |actually )?know (?:anyone|anybody|any ?one|any people)(?=\s*(?:[.,!?]|$|here|there|in\b|around|near|yet|on\b|who\b|that\b|using))|(?:^|\s)(?:אני )?(?:עוד )?לא מכירה? (?:כאן |פה )?(?:אף אחד|אף אחת|אנשים)(?=[\s.,!?]|$)/iu;

const cleared = (state) => ({ ...state, offer: null, browse: null, naming_group: false });
const offer = (lang) => say(lang, "Want to put your shelf on the map, so people near you can borrow from you? They'd see your initials, your neighborhood or town and your books, never your name or address, and you say yes or no each time someone asks. Reply yes or no.");
// For someone with no books here yet: their photo is the first step.
const offerFirst = (lang) => say(lang, "Want to put your shelf on the map, so people near you can borrow from you? Send me one photo of your books. They'd see your initials, your neighborhood or town and your books, never your name or address, and you say yes or no each time someone asks.");
const noBooks = async (user, deps) => !!deps.existingBooks && !(await deps.existingBooks(user)).length;

// A drawn map (public/dewey/map.jpg): invented streets and no words, so it works in every language and shows
// nobody's shelf. It goes with one message, once. WhatsApp allows 1,024 characters with a picture.
const MAP_PICTURE = `${APP_URL}/dewey/map.jpg`;
export function withMap(out) {
  const last = out.replies.at(-1);
  if (out.state.map_shown || typeof last !== 'string' || last.length > 1000) return out;
  return { ...out, state: { ...out.state, map_shown: true }, replies: [...out.replies.slice(0, -1), { text: last, image: MAP_PICTURE }] };
}
export const onlyFriendsSee = (lang) => say(lang, 'I only show it to your friends, unless you tell me to share it.');
const asking = (state) => ({ ...state, near_asked: true, near_ask: true });
const askWhere = (lang, state, then, before = '') => ({
  kind: 'area_ask', state: { ...state, area_ask: { then } },
  replies: [[before, say(lang, 'What neighborhood or town are you in? Just the area, no street needed.')].filter(Boolean).join(' ')],
});

async function streetAround(user, deps) {
  try {
    const place = await deps.myPlace?.(user);
    const all = place && await deps.street?.all();
    return (all || []).filter((b) => metersBetween(place, b) <= AROUND).length;
  } catch (e) {
    console.error('agent bookcases nearby', e.message);
    return 0;
  }
}

// Something to read until they know someone here.
async function bookcases(user, deps) {
  const { lang } = user;
  const url = `${APP_URL}/bookcases`;
  const count = await streetAround(user, deps);
  if (count) return sayN(lang, count, "There's also {count} street bookcase near you, where anyone can take a book: {url}", 'There are also {count} street bookcases near you, where anyone can take a book: {url}', { url });
  return say(lang, 'There are also street bookcases, where anyone can take a book: {url}', { url });
}

// What's around someone who has no friends here yet. nobody: they said they know nobody.
export async function readersNearby(user, deps, before, { nobody = false } = {}) {
  const { lang } = user;
  const state = { ...cleared(before), ...(nobody && { knows_nobody: true }) };
  const { share, area } = await deps.nearbyState(user);
  if (!area) return askWhere(lang, state, 'readers', say(lang, "You don't need to know anyone: on Shelf you can borrow from readers near you."));
  const { books } = await deps.availableBooks(user, {});
  const around = books.filter((b) => b.source === 'nearby').length;
  const found = around
    ? sayN(lang, around, '📍 Readers near you are lending {count} book. Text "books" to see it.', '📍 Readers near you are lending {count} books. Text "books" to see them.')
    : [say(lang, 'Nobody near {area} is lending to readers nearby yet.', { area }), await bookcases(user, deps)].join(' ');
  return { kind: 'readers', state: share ? state : asking(state), replies: [[found, share ? '' : offer(lang)].filter(Boolean).join('\n\n')] };
}

// Someone's first "hi": who he is, what the map looks like, and one question. null for someone who has said
// where they are, on the website.
export async function mapWelcome(user, deps, state) {
  const { lang } = user;
  if (!deps.nearbyState || !deps.setArea) return null;
  const known = await deps.nearbyState(user).catch((e) => { console.error('agent map welcome', e.message); return { area: '?' }; });
  if (known.area) return null;
  return withMap({ kind: 'hello', state: { ...state, area_ask: { then: 'map' } }, replies: [[
    say(lang, "Hi, I'm Dewey 🤓, Shelf's librarian. People here lend each other their books, and this is what our map looks like: each green area is a neighborhood, with how many books you can borrow there."),
    `${say(lang, 'What neighborhood or town are you in? Just the area, no street needed.')} ${onlyFriendsSee(lang)}`,
  ].join('\n\n')] });
}

// The map for someone with no books to borrow yet. It never promises shelves near them that aren't there
// (Shimon, 30 December 2026: nobody should join and see nothing).
export async function emptyMap(user, deps, url) {
  const count = await streetAround(user, deps);
  return count
    ? sayN(user.lang, count, "🗺️ Here's your map, with {count} street bookcase near you, where anyone can take a book: {url}", "🗺️ Here's your map, with {count} street bookcases near you, where anyone can take a book: {url}", { url })
    : say(user.lang, "🗺️ Here's the map of shelves: {url}", { url });
}
const mapLink = async (user, deps) => (deps.signInLink ? deps.signInLink(user, '/bookcases').catch((e) => { console.error('agent map link', e.message); return null; }) : null);
const signsIn = (lang) => say(lang, "The link signs you in, so don't share it.");

// They said where they are: the real map, and whether they want to be on it.
export async function theMap(user, deps, before) {
  const { lang } = user;
  const state = cleared(before);
  const [{ share, area }, { books }, url, none] = await Promise.all([
    deps.nearbyState(user), deps.availableBooks(user, {}),
    mapLink(user, deps),
    noBooks(user, deps),
  ]);
  const map = !url ? ''
    : books.length ? sayN(lang, books.length, "🗺️ Here's your map, with the book you can borrow and the shelves near you: {url}", "🗺️ Here's your map, with {count} books you can borrow and the shelves near you: {url}", { url })
      : [share !== true && area ? say(lang, 'Nobody near {area} is lending from home yet, so yours can be the first shelf there.', { area }) : '', await emptyMap(user, deps, url)].filter(Boolean).join('\n\n');
  const ask = share !== null ? '' : none ? offerFirst(lang) : offer(lang);
  return {
    kind: 'map', photo_tip: none && !!ask,
    state: ask ? { ...state, near_ask: true, near_asked: !none, map_offered: true, ...(none && askingTitle()) } : state,
    replies: [[map && `${map}\n${signsIn(lang)}`, ask].filter(Boolean).join('\n\n')],
  };
}

// "Is there a link to the map?"
export async function showMap(user, deps, state) {
  const [url, { books }] = await Promise.all([mapLink(user, deps), deps.availableBooks(user, {})]);
  const { lang } = user;
  const map = !url ? say(lang, "🗺️ Here's the map of shelves: {url}", { url: `${APP_URL}/bookcases` })
    : [books.some((b) => b.source === 'nearby')
      ? sayN(lang, books.length, "🗺️ Here's your map, with the book you can borrow and the shelves near you: {url}", "🗺️ Here's your map, with {count} books you can borrow and the shelves near you: {url}", { url })
      : await emptyMap(user, deps, url), signsIn(lang)].join('\n');
  return { kind: 'link', state, replies: [map] };
}

// "No" to where they are: the map all the same, and their books.
export async function withoutArea(user, deps, state) {
  const [url, none] = await Promise.all([mapLink(user, deps), noBooks(user, deps)]);
  const map = url && `${say(user.lang, "🗺️ Here's the map of shelves: {url}", { url })}\n${signsIn(user.lang)}`;
  const reply = [map ? `👍 ${map}` : '👍', none && askForPhoto(user.lang)].filter(Boolean).join(map ? '\n\n' : ' ');
  return { kind: 'area', words: 'no', photo_tip: none, state: none ? { ...state, ...askingTitle() } : state, replies: [reply] };
}

// "Share nearby", "stop sharing nearby". sure: in those words, or a yes to his question.
export async function changeNearby(user, on, deps, before, { sure = true } = {}) {
  const { lang } = user;
  const state = cleared(before);
  const only = (text, next = state) => ({ kind: 'share_nearby', state: next, replies: [text] });
  if (on && !sure) return only(offer(lang), asking(state));
  const r = await deps.shareNearby(user, on);
  if (r.needs_area) return askWhere(lang, state, 'share');
  if (on && await noBooks(user, deps)) {
    return { ...only(say(lang, '✓ Done. Your shelf goes on the map as soon as you add a book. Send me one photo of a few of them. Text "stop sharing nearby" to end it.'), { ...state, ...askingTitle() }), photo_tip: true };
  }
  // Someone who began with a photo hasn't seen the map yet, and now they're on it.
  const url = on && !state.map_offered ? await mapLink(user, deps) : null;
  // Only the town: their neighbors can't see how near it is, so he asks for the neighborhood, once.
  const hood = on && r.town && !state.hood_asked ? say(lang, 'What neighborhood of {area} are you in? Then your neighbors can find your shelf. Just the area, no street needed.', { area: r.area }) : '';
  const next = hood ? { ...state, hood_asked: true, area_ask: { then: 'hood', town: r.area } } : state;
  return only(on
    ? [say(lang, '✓ Readers near you can now see your books and ask for them. They see your initials and {area}. Text "stop sharing nearby" to end it.', { area: r.area }),
      url && `${say(lang, "🗺️ Here's the map of shelves: {url}", { url })}\n${signsIn(lang)}`, hood].filter(Boolean).join('\n\n')
    : say(lang, '✓ Readers near you no longer see your books. Friends and your groups still do.'), next);
}

// "Yes, sure" and "yes, put me on the map" too, but nothing with a condition in it ("yes, but only friends"):
// it's what puts their books in front of people they don't know.
const GLADLY = /^(?:(?:yes|yep|yeah|yup|sure|ok|okay|absolutely|definitely|of course|great|perfect|why not|please|thanks|thank you|do it|go ahead|let['’]?s do it|that|this|it|sounds (?:good|great|fine)|(?:that|it)['’]?s (?:fine|great|good|ok|okay)|i['’]?d (?:love|like) to|i would (?:love|like) to|i want to|happy to|to|join(?: the map)?|(?:put|add) (?:me|it|my (?:shelf|books))|(?:on|to) (?:it|the map)|the map|כן|בטח|ברור|בשמחה|בבקשה|תודה|מעולה|למה לא|אשמח)(?=[\s.,!👍🙏]|$)[\s.,!👍🙏]*)+$/iu;
const AGREES = /^(?:yes|yep|yeah|yup|sure|ok|okay|absolutely|definitely|of course|please|why not|sounds|happy to|i['’]?d (?:love|like)|כן|בטח|ברור|בשמחה|אשמח)(?=[\s.,!]|$)/iu;
const DECLINES = /^(?:no|nope|not now|לא)(?:[\s,.!]+(?:not now|not yet|not for now|i['’]?m good|i['’]?m fine|thanks|thank you|leave (?:it|things)(?: as (?:it is|they are))?|לא עכשיו|תודה))*[\s.,!]*$/iu;
export const readNearAsk = (said) => (NO.test(said) || DECLINES.test(said) ? { no: true } : YES.test(said) || (AGREES.test(said) && GLADLY.test(said)) ? { yes: true } : null);
// They asked something first: he answers, and then asks again, once.
export function nearAgain(lang, ask, said, out) {
  if (!ask || ask === 'again' || !/[?？؟]/.test(said) || !['explain', 'chat', 'nearby', 'readers'].includes(out.kind) || out.state.near_ask || out.state.area_ask) return null;
  return { line: say(lang, 'Shall I put your shelf on the map for people near you? Reply yes or no.'), state: { ...out.state, near_ask: 'again' } };
}
export async function answerNearAsk(user, answer, deps, state) {
  if (answer.yes) return changeNearby(user, true, deps, state);
  await deps.shareNearby(user, false);
  return { kind: 'offer_no', state, replies: [say(user.lang, 'No problem! If you change your mind, text "share nearby".')] };
}

// Someone new who hasn't been asked where they are, because they didn't begin with a hello.
export const newHere = (user, state, at = Date.now()) => !state.map_shown && !state.map_offered && !state.near_asked && !!user.created_date && at - new Date(user.created_date).getTime() <= NEW_FOR;

// New people are asked once, when they've just added books. Anyone from before turns it on themselves.
export async function nearNudge(user, deps, state, at = Date.now()) {
  if (state.near_asked || !deps.nearbyState || !user.created_date || at - new Date(user.created_date).getTime() > NEW_FOR) return null;
  if ((await deps.nearbyState(user)).share !== null) return null;
  // He explained it when he showed them the map.
  const line = state.map_offered ? say(user.lang, 'Shall I put your shelf on the map for people near you? Reply yes or no.') : offer(user.lang);
  return { line, state: asking(state) };
}
