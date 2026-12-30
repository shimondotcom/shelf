// Getting started with other people, all inside the chat: joining through a friend's or a
// group's link, seeing what can be borrowed, and inviting others.
//
//   … my invite code is K7QP2MX4   what an invite link sends (joinText in functions/shared/invites.ts)
//   books / more                what friends and groups have to lend, five at a time
//   invite                      a message to forward to friends
//   start a group for <name>    a lending group, after a yes: he first says how many friends it
//                               takes to open (functions/shared/groupGoal.ts). Then a message to
//                               drop in the group chat
//   invite to <group>           that group's message again
//   map                         the map of shelves (strangers.js)
//   readers near me             borrowing from readers nearby (strangers.js)
//   share nearby                ... and sharing with them, or "stop sharing nearby"
//   friends / remove <name> / leave <group> / undo
//
// Each works in Hebrew too: קוד ההזמנה שלי: <code>, ספרים / עוד, להזמין, לפתוח קבוצה בשם <name>,
// להזמין לקבוצה <name>, חברים / להסיר <name> / לצאת מ<name> / ביטול.
//
// deps (inviteDeps.js): joinByCode, availableBooks, friendInvite, groupInvite, startGroup,
//   undoJoin, removeFriend, leaveGroup, people, bookPageLink (all the covers on a web page),
//   and signInLink for the plan page.
import { watchUrl } from '../shared/video.js';
import { askForPhoto, askingTitle } from './addBook.js';
import { askForBooks, askToStart, notOpenYet } from './groupBooks.js';
import { GOAL } from '../shared/groupGoal.js';
import { readJoinCode } from '../shared/invites.js';
import { OPENER, firstName } from './reading.js';
import { cleanAuthor } from './conversation.js';
import { changeNearby, emptyMap, onlyFriendsSee, readersNearby, showMap, withMap } from './strangers.js';
import { depositLine } from './find.js';
import { say, sayN } from './lang.js';
import { NO, YES } from './tasks.js';

const PAGE = 5;

// While Shelf is invite-only, for someone nobody has let in yet (functions/shared/inviteOnly.ts).
export const waitlisted = (lang) => say(lang, "Shelf is invite-only for now, so you're on the waitlist. I'll text you here when there's room. If a friend is on Shelf, their invite link lets you in right away.");

// What they get instead of a conversation.
export function waitlistReply(user, state) {
  if (state.waitlisted) return `${say(user.lang, "You're still on the waitlist. I'll text you here when there's room, or a friend's invite link lets you in right away.")} ${say(user.lang, "Already have an account on the website? Connect this number to it: {page}", { page: 'shelf.is/connect-whatsapp?again=1' })}`;
  return `${say(user.lang, "Hi{name}, I'm Dewey 🤓, your Shelf librarian.", { name: firstName(user) })} ${waitlisted(user.lang)}`;
}

const shortTitle = (t) => { const s = String(t).split(':')[0].trim(); return s.length > 60 ? `${s.slice(0, 59)}…` : s; };

const cleanName = (s) => String(s || '').trim().replace(/^["“'‘״]+|["”'’״.!?]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

const START_GROUP = [
  /^(?:(?:i want to|i'd like to|can you|let's|please)\s+)?(?:start|create|make|open|set up)\s+(?:a|an|the|my|our)?\s*(?:new\s+)?(?:(?:book|lending|reading)\s+)?(?:group|club)\b[\s:,-]*(?:(?:for|called|named)\b\s*)?(.*)$/i,
  /^(?:(?:אני רוצה|אפשר|בואו|בוא|בבקשה)\s+)?(?:לפתוח|לפתוח לי|פתחו|פתח|תפתח|נפתח|ליצור|צרו|צור|להקים)\s+(?:קבוצה|קבוצת קריאה|מועדון קריאה|מועדון ספר|מועדון)(?=$|[\s:,-])(?:\s+חדשה?(?=$|\s))?[\s:,-]*(?:(?:בשם|עבור)\s+)?(.*)$/,
];
const BOOKS = /^(?!.*\blooking\b)(?:(?:show me |see |browse )?(?:(?:the|all|available) )*books|browse|what(?:'s| is) available|(?:what|which) books (?:are|can|do).*|what can i borrow|show me what(?:'s| is) available|(?:ה)?ספרים|(?:איזה|אילו|מה) ספרים .*|מה (?:יש|זמין|פנוי|אפשר לשאול|יש לשאול))[?.! ]*$/i;
const INVITE = /^(?:(?:(?:how (?:do|can) i|i want to|can i)\s+)?(?:invite|add (?:a )?friends?)|(?:(?:איך|אני רוצה|אפשר)\s+)?(?:להזמין|הזמנה|תזמין|הזמינו))(?:\s+(.*?))?[?.!]*$/i;

const first = (text, patterns) => { for (const re of patterns) { const m = text.match(re); if (m) return m; } return null; };

const ownGroup = (name) => (/^(?:it|my group|the group|this group|הקבוצה(?: שלי)?|אותה)$/i.test(name) ? '' : cleanName(name));

export function readCommand(text, state = {}) {
  const t = String(text || '').trim();
  if (!t) return null;
  const code = readJoinCode(t);
  if (code) return { type: 'join', code };
  // The answer to "What should the group be called?"
  if (state.naming_group && /^(?:no|nope|no thanks|cancel|undo|never ?mind|stop|לא|ביטול|בטל|עזוב|עזבו)[.! ]*$/i.test(t)) return { type: 'cancel_group' };
  // "Shall I start it?" Only the next message answers that (conversation.js).
  if (state.starting_group && YES.test(t)) return { type: 'start_group', name: state.starting_group, sure: true };
  if (state.starting_group && NO.test(t)) return { type: 'cancel_group' };
  let m;
  if (/^(?:please )?(?:share (?:my (?:books|shelf) )?(?:nearby|with (?:readers|people) (?:nearby|near me|around me))|לשתף (?:בסביבה|עם קוראים (?:בסביבה|לידי)))[.! ]*$/i.test(t)) return { type: 'share_nearby', on: true };
  if (/^(?:please )?(?:(?:stop|don['’]?t) (?:sharing|share) (?:my (?:books|shelf) )?(?:nearby|with (?:readers|people) (?:nearby|near me|around me))|להפסיק לשתף (?:בסביבה|עם קוראים (?:בסביבה|לידי)))[.! ]*$/i.test(t)) return { type: 'share_nearby', on: false };
  if ((m = first(t, START_GROUP))) return { type: 'start_group', name: cleanName(m[1]) };
  if (BOOKS.test(t)) return { type: 'books' };
  if (/^(?:more|next|show more|more books|עוד|עוד ספרים|הבא)[.! ]*$/i.test(t) && state.browse) return { type: 'more' };
  if (/^(?:(?:new|reset) (?:my )?(?:invite )?link|קישור חדש)[.! ]*$/i.test(t)) return { type: 'invite', reset: true };
  if (/^(?:group (?:link|invite)|קישור לקבוצה)[.! ]*$/i.test(t)) return { type: 'invite_group', name: '' };
  if ((m = t.match(INVITE))) {
    const to = (m[1] || '').match(/^(?:.*\s)?(?:to\s+(?:the\s+|my\s+)?|לקבוצה\s+|לקבוצת\s+)(.+)$/i);
    const name = cleanName(to?.[1]);
    return name && !/^shelf$/i.test(name) ? { type: 'invite_group', name } : { type: 'invite' };
  }
  if (/^(?:(?:hi |hey )?(?:is there|do you have|(?:can|could) (?:i|you) (?:please )?(?:get|have|see|send|show)|send|show|give|open|see|where(?:['’]s| is| can i (?:find|see))|how (?:do|can) i (?:find|see|open|get to))(?: me)? )?(?:(?:a|the|my) )?(?:link (?:to|for) (?:(?:the|my) )?)?(?:(?:shelf|shelves|book) )?map(?: link| of (?:the )?(?:shelves|books))?(?: please)?[?.! ]*$|^(?:(?:איפה|יש|שלחו? לי את|תראה לי את|אפשר לראות את) )?(?:קישור ל|לינק ל|ה)?מפה[?.! ]*$/i.test(t)) return { type: 'map' };
  if (/^(?:(?:find |any )?(?:readers|book lovers) (?:near me|nearby|around here|in my (?:area|city|town))|קוראים (?:לידי|באזור(?: שלי)?|בסביבה))[?.! ]*$/i.test(t)) return { type: 'readers' };
  if (/^(?:undo|ביטול|בטל)[.! ]*$/i.test(t) && state.last_join) return { type: 'undo' };
  if (/^(?:(?:my )?(?:friends|groups|friends and groups)|חברים|קבוצות|החברים שלי|הקבוצות שלי)[?.! ]*$/i.test(t)) return { type: 'people' };
  if ((m = t.match(/^(?:remove|unfriend|להסיר(?: את)?)\s+(\D.*)$/i))) return { type: 'remove', name: cleanName(m[1]) };
  if ((m = t.match(/^(?:leave\s+(?:the\s+)?|(?:לצאת|לעזוב)\s+(?:את\s+|מהקבוצה\s+|מקבוצת\s+|מ-?\s*))(.+)$/i))) return { type: 'leave', name: cleanName(m[1]) };
  // He said how it works when he asked for the name.
  return state.naming_group ? { type: 'start_group', name: cleanName(t), sure: true } : null;
}

// "To the book club", "invite a friend to my group" and "an invitation for it": which of their
// groups they mean, by its name or as the one they last named. `talk` is the conversation so far
// (talk.js). Without the word "invite" it only counts right after an invitation.
const INVITED = ['invite', 'invite_group'];
const SAME_GROUP = /(?:^|\s)(?:(?:to|for|into)\s+(?:it|(?:that|this|my|the|our)(?:\s+(?:one|group))?)|אליה|לקבוצה(?:\s+(?:הזאת|הזו|שלי|שלנו))?)[?.! ]*$/i;
const AROUND = new Set(`to the a an for into in on of my our that this it group club chat no not i i'm im meant mean want would like can could you please and
  invite invites invitation inviting add join link message text friend friends someone somebody people person them him her me give send get one actually sorry
  לקבוצה לקבוצת קבוצה קבוצת של שלי את אני רוצה להזמין הזמנה חבר חברה חברים מישהו בבקשה לא התכוונתי קישור הודעה`.split(/\s+/));
const wordsIn = (s) => String(s || '').toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
export async function readGroupInvite(text, command, state, user, deps, at) {
  const last = (state.talk || []).at(-1);
  const recent = !!last && INVITED.includes(last.kind) && at - last.at < 3600000;
  const words = wordsIn(text);
  const same = SAME_GROUP.test(text);
  const asks = command?.type === 'invite' ? !command.reset && words.length > 1 : command?.type === 'invite_group' ? same : !command && recent;
  if (!deps.people || !asks || words.length > 20) return command;
  const { groups } = await deps.people(user);
  const named = groups.filter((g) => {
    const name = wordsIn(g);
    return name.length && name.every((w) => words.includes(w)) && words.every((w) => name.includes(w) || AROUND.has(w));
  }).sort((a, b) => wordsIn(b).length - wordsIn(a).length)[0];
  if (named) return { type: 'invite_group', name: named };
  if (!same || !groups.length) return command;
  const before = (state.talk || []).filter((t) => at - t.at < 3600000).reverse()
    .map((t) => groups.find((g) => wordsIn(g).length && wordsIn(g).every((w) => wordsIn(t.q).includes(w)))).find(Boolean);
  return { type: 'invite_group', name: before || '' };
}

// The next few books they can borrow. Numbers carry on from page to page, and every book
// shown stays on offer, so "3" still works after "more".
async function browse(user, scope, deps, state, { shown = [] } = {}) {
  const { lang } = user;
  const { total, books, alone, closed } = await deps.availableBooks(user, scope);
  const seen = new Set(shown.map((b) => b.book_id));
  const page = books.filter((b) => !seen.has(b.book_id)).slice(0, PAGE);
  // Covers are for the web page; the offer is saved with the conversation.
  const options = [...shown, ...page.map(({ cover, ...b }) => b)];
  const left = books.filter((b) => !seen.has(b.book_id)).length - page.length;
  if (!page.length) return { total, alone, closed, state: { ...state, browse: null }, lines: [] };
  const lines = page.map((b, i) => {
    const from = scope.friend ? '' : ` (${say(lang, b.owner)}${!scope.group && b.group_name ? `, ${b.group_name}` : ''})`;
    return `${shown.length + i + 1}. ${shortTitle(b.title)}${b.author ? ` ${say(lang, 'by')} ${cleanAuthor(b.author)}` : ''}${from}`;
  });
  lines.push(left > 0
    ? say(lang, 'Reply with a number and I\'ll ask to borrow it, or "more" for {count} more.', { count: left })
    : say(lang, "Reply with a number and I'll ask to borrow it."));
  const deposit = shown.some((b) => b.deposit) ? '' : depositLine(lang, page); // once per list
  if (deposit) lines.push('', deposit);
  const url = left > 0 && !shown.length ? await pageLink(user, scope, deps) : null;
  if (url) lines.push('', say(lang, 'Or see all {count} with their covers: {url}', { count: total, url }));
  return { total, alone, lines, state: { ...state, browse: { scope }, offer: { kind: 'borrow', options, browse: true } } };
}

const forward = (state, first, message) => ({ state, replies: [first, message] });

// Someone used an invite link. A friend's asks where they are first (near.js reads the answer and
// comes back here with `asked`), because only people near each other are connected.
export async function join(user, code, isNew, deps, state, { asked = false } = {}) {
  const { lang } = user;
  const r = await deps.joinByCode(user, code, { askArea: !asked && !!deps.setArea });
  const name = say(lang, r.name || '');
  const hello = isNew ? say(lang, "Hi{name}, I'm Dewey 🤓, your Shelf librarian.", { name: firstName(user) }) : '';
  const parts = (...p) => p.filter(Boolean).join('\n\n');
  // Someone new gets the video of how Shelf works once they're in, which can be a message later:
  // first he may ask where they are.
  if (isNew) state = { ...state, new_here: true };
  if (r.kind === 'self') return { state, replies: [say(lang, "That's your own invite link 🙂 Forward it to a friend, and you'll be connected when they press send.")] };
  if (r.kind === 'removed') return { state, replies: [parts(hello, say(lang, "You can't join {name} with this link. Ask one of its admins to add you.", { name }))] };
  if (r.kind === 'no_invites') return { state: { ...state, waitlisted: true }, replies: [parts(hello, say(lang, "{name}'s invites have run out for now, so you're on the waitlist. I'll text you here when there's room.", { name }))] };
  if (r.kind === 'ask_area') {
    return withMap({
      state: { ...state, reading: null, offer: null, browse: null, naming_group: false, area_ask: { then: 'join', code } },
      replies: [parts([hello, say(lang, 'Shelf is for borrowing books from people near you.')].filter(Boolean).join(' '), `${askTown(lang)} ${onlyFriendsSee(lang)}`)],
    });
  }
  if (r.kind === 'far') {
    return { state, photo_tip: true, replies: [parts(hello, say(lang, '{name} is too far away to swap books with, so I haven\'t connected you two. Shelf works with friends nearby: text "invite" to bring them in, or send me a photo of your books to start your shelf.', { name }))] };
  }
  if (r.kind === 'invalid' && await deps.stillWaiting?.(user)) {
    return { state: { ...state, waitlisted: true }, replies: [parts(hello, say(lang, "That invite link doesn't work anymore. Ask for a new one."), waitlisted(lang))] };
  }
  if (r.kind === 'invalid') {
    return { state: isNew ? { ...state, reading: { ask: 'start' } } : state, replies: [parts(hello, say(lang, "That invite link doesn't work anymore. Ask for a new one."), isNew && say(lang, OPENER))] };
  }

  // Reached a link instead of a list: a title they text next is searched for (awaiting_title).
  const scope = r.kind === 'friend' ? { friend: r.email, friend_id: r.id, name } : { group: { id: r.id, name: r.name } };
  const next = { ...state, new_here: false, naming_group: false, offer: null, browse: null, last_join: r.undo || state.last_join };
  // With no books here yet, they're asked for one of theirs. A title on its own is then that
  // one, so they aren't told to text a title to borrow too.
  const start = !r.already && !(deps.existingBooks && (await deps.existingBooks(user)).length);
  const { total } = await deps.availableBooks(user, scope);
  // The map of shelves, signed in, rather than a long list of books that nobody looked at (Shimon, 30 December 2026).
  const map = deps.signInLink ? await deps.signInLink(user, '/bookcases').catch((e) => { console.error('agent map link', e.message); return null; }) : null;
  const url = total && !map ? await pageLink(user, scope, deps) : null;
  let intro, books;
  let after = next;
  if (r.kind === 'friend') {
    intro = r.already
      ? say(lang, 'You and {name} are already connected.', { name })
      : say(lang, 'You and {name} are now connected, so you can see each other\'s books. Reply "undo" if that\'s a mistake.', { name });
  } else {
    intro = r.already
      ? say(lang, "You're already in {name}.", { name })
      : [
        sayN(lang, r.members, "You're in {name}, with {count} member.", "You're in {name}, with {count} members.", { name }),
        r.opened ? say(lang, 'You made it {goal} friends, so the group is open now 🎉', { goal: r.opened }) : '',
        say(lang, 'They can see your name and your books. Your number is only shown to someone you ask to borrow from. Reply "undo" if that\'s a mistake.'),
      ].filter(Boolean).join(' ');
  }
  if (r.goal) {
    books = [notOpenYet(lang, r.goal), r.already
      ? say(lang, 'Text "invite to {name}" and I\'ll write a message you can forward.', { name })
      : say(lang, "I'll tell you when it does.")].join(' ');
  } else if (map) {
    after = { ...next, awaiting_title: start || !total ? false : 'maybe' };
    books = [
      total ? '' : r.kind === 'friend'
        ? say(lang, "{name} hasn't added any books yet.", { name })
        : say(lang, 'Nobody has added books yet, so you can be the first.'),
      total
        ? sayN(lang, total, "🗺️ Here's your map, with the book you can borrow and the shelves near you: {url}", "🗺️ Here's your map, with {count} books you can borrow and the shelves near you: {url}", { url: map })
        : await emptyMap(user, deps, map),
      say(lang, "The link signs you in, so don't share it."),
    ].filter(Boolean).join('\n\n');
  } else if (url) {
    after = { ...next, awaiting_title: start ? false : 'maybe' };
    books = [
      r.kind === 'friend'
        ? sayN(lang, total, "📚 Here's the book you can borrow from {name}: {url}", '📚 Here are all {count} books you can borrow from {name}: {url}', { name, url })
        : sayN(lang, total, "📚 Here's the book you can borrow: {url}", '📚 Here are all {count} books you can borrow: {url}', { url }),
      start ? say(lang, 'Tap one to ask for it. The link is just for you.') : say(lang, "Tap one to ask for it, or text me its title. The link is just for you."),
    ].join('\n\n');
  } else if (total) {
    const seen = await browse(user, scope, deps, next);
    after = seen.state;
    books = [canBorrow(lang, total), ...seen.lines].join('\n');
  } else {
    books = r.kind === 'friend'
      ? say(lang, '{name} hasn\'t added any books yet. Text me "books" any time to check again.', { name })
      : say(lang, 'Nobody has added books yet, so you can be the first.');
  }
  const video = state.new_here && !r.already && say(lang, "▶️ Here's how it works. Watch our 1-minute video: {url}", { url: watchUrl(lang) });
  if (start) after = { ...after, reading: null, ...askingTitle() };
  const ask = start && (r.kind === 'friend' ? askForPhoto(lang) : r.goal ? askToStart(lang) : askForBooks(lang, total));
  return { state: after, replies: [parts([hello, intro].filter(Boolean).join(' '), video, books, ask)] };
}

// A private page with every book and its cover, or null: then the list in the chat will do.
const pageLink = async (user, scope, deps) =>
  (deps.bookPageLink ? deps.bookPageLink(user, scope).catch((e) => { console.error('agent bookPageLink', e.message); return null; }) : null);

export const askTown = (lang) => say(lang, 'What neighborhood or town are you in? Just the area, no street needed.');
const canBorrow = (lang, n) => sayN(lang, n, '📚 {count} book you can borrow:', '📚 {count} books you can borrow:');
export const nobodyYet = (lang) => say(lang, 'You\'re not connected to anyone yet. Text "invite" to bring in friends.');
const groupHint = (lang) => say(lang, 'For a whole group chat, text me "start a group for" and its name.');
const groupReady = (lang, name) => say(lang, 'Forward this next message to the group chat. Anyone who taps it joins {name} right away, and can see what everyone has to lend.', { name });

// The same for one that isn't open yet, and the group they'd start.
const helpOpen = (lang, goal) => `${say(lang, 'Forward this next message to your friends or to a group chat.')} ${notOpenYet(lang, goal)}`;

async function inviteFriends(user, deps, state, reset = false) {
  const { lang } = user;
  const [{ message, left }, { groups }] = await Promise.all([deps.friendInvite(user, { reset }), deps.people(user)]);
  return forward(state, [
    reset ? say(lang, 'Your old link no longer works.') : '',
    say(lang, 'Forward this next message to your friends. When someone near you presses send, you two are connected.'),
    typeof left !== 'number' ? '' : left
      ? sayN(lang, left, 'You have {count} invite left.', 'You have {count} invites left.')
      : say(lang, "You've used all your invites for now. Friends who are already on Shelf can still connect with you, and new people join the waitlist."),
    groups.length ? say(lang, 'For a group you\'re in, text "invite to" and its name.') : groupHint(lang),
  ].filter(Boolean).join('\n\n'), message);
}

const disconnected = (lang, name) => say(lang, '✓ You and {name} are no longer connected.', { name: say(lang, name || 'A member') });
export const hasLeft = (lang, name) => say(lang, "✓ You've left {name}.", { name });
export const leftNow = (lang, name) => `${hasLeft(lang, name)} ${say(lang, 'If that was a mistake, text "undo" and you\'re back in.')}`; // leaveGroup.js
export const onlyAdmin = (lang, name) => say(lang, "You're the only admin of {name}. Make someone else an admin on shelf.is first.", { name });

export async function handleCommand(user, cmd, deps, before, { isNew = false } = {}) {
  const state = { ...before, naming_group: false, starting_group: null };
  const { lang } = user;
  const only = (text, next = state) => ({ state: next, replies: [text] });

  switch (cmd.type) {
    case 'join':
      return join(user, cmd.code, isNew, deps, state);

    case 'books':
    case 'more': {
      const more = cmd.type === 'more';
      const scope = more ? state.browse.scope : {};
      const shown = more && state.offer?.browse ? state.offer.options : [];
      const r = await browse(user, scope, deps, state, { shown });
      if (r.lines.length) return only([more ? '' : canBorrow(lang, r.total), ...r.lines].filter(Boolean).join('\n'), r.state);
      if (more) return only(say(lang, "That's all of them."), { ...r.state, offer: state.offer });
      if (r.alone) return deps.nearbyState ? readersNearby(user, deps, state) : only(nobodyYet(lang));
      if (r.closed?.length) {
        const [{ name, ...goal }] = r.closed;
        return only(`${say(lang, "Your group {name} isn't open yet.", { name })} ${notOpenYet(lang, goal)} ${say(lang, 'Text "invite to {name}" and I\'ll write a message you can forward.', { name })}`);
      }
      return only(say(lang, 'Nobody you know has a book free to lend right now. Text "invite" to bring in more friends.'));
    }

    case 'invite':
      return inviteFriends(user, deps, state, cmd.reset);

    case 'invite_group': {
      const r = await deps.groupInvite(user, cmd.name);
      if (r.message) return forward(state, r.goal ? helpOpen(lang, r.goal) : groupReady(lang, r.name), r.message);
      if (r.off) return only(say(lang, "The join link for {name} is turned off. You can turn it back on from the group's page on shelf.is.", { name: r.name }));
      if (r.notAdmin) return only(say(lang, 'Only an admin of {name} can invite people to it.', { name: r.name }));
      if (r.choose) return only([say(lang, 'Which group? Text "invite to" and its name:'), ...r.choose.map((n) => `• ${n}`)].join('\n'));
      return only(cmd.name
        ? say(lang, 'You\'re not in a group called {name}. Text "start a group for" and a name to make one.', { name: cmd.name })
        : say(lang, 'You\'re not in a group yet. Text "start a group for" and a name to make one.'));
    }

    case 'map':
      return showMap(user, deps, state);
    case 'readers':
      return readersNearby(user, deps, state);

    case 'share_nearby':
      return changeNearby(user, cmd.on, deps, state);

    case 'start_group': {
      if (!cmd.name) return only(say(lang, 'What should the group be called? It opens when {goal} friends have joined, and then you can all borrow from each other.', { goal: GOAL }), { ...state, naming_group: true });
      if (!cmd.sure) {
        return only(say(lang, '{name} opens when {goal} friends have joined. Until then you can all add books and see what\'s waiting, and after that you can borrow from each other. Shall I start it?', { name: cmd.name, goal: GOAL }),
          { ...state, offer: null, browse: null, reading: null, starting_group: cmd.name });
      }
      const r = await deps.startGroup(user, cmd.name);
      if (r.limit) {
        const link = deps.signInLink ? await deps.signInLink(user, '/plan').catch(() => null) : null;
        return only(link
          ? say(lang, 'The free plan includes one group you run. Shelf Plus ($4 a month) has no limit: {url}', { url: link })
          : say(lang, 'The free plan includes one group you run. Shelf Plus ($4 a month) has no limit.'));
      }
      return forward(state, say(lang, '✓ {name} is ready. Forward this next message to your friends or to a group chat. Whoever taps it is in right away, and I\'ll tell you when they join.', { name: r.name }), r.message);
    }

    case 'cancel_group':
      return only(say(lang, 'OK, no new group.'));

    case 'undo': {
      const undone = await deps.undoJoin(user, state.last_join);
      const { name, kind } = state.last_join;
      if (!undone) return only(onlyAdmin(lang, name));
      return only(kind === 'friend' ? disconnected(lang, name) : hasLeft(lang, name),
        { ...state, last_join: null, offer: null, browse: null });
    }

    case 'people': {
      const { friends, groups } = await deps.people(user);
      if (!friends.length && !groups.length) return only(nobodyYet(lang));
      return only([
        friends.length ? say(lang, 'Friends: {names}.', { names: friends.map((n) => say(lang, n)).join(', ') }) : say(lang, 'No friends yet.'),
        groups.length ? say(lang, 'Groups: {names}.', { names: groups.join(', ') }) : '',
        say(lang, 'Text "invite" to add people, "remove" and a friend\'s name, or "leave" and a group\'s name.'),
      ].filter(Boolean).join('\n'));
    }

    case 'remove': {
      const names = await deps.removeFriend(user, cmd.name);
      if (names.length === 1) return only(disconnected(lang, names[0]), { ...state, offer: null, browse: null });
      if (names.length) return only(say(lang, 'Which one? {names}. Text "remove" and the full name.', { names: names.join(', ') }));
      return only(say(lang, "You're not connected to anyone called {name}.", { name: cmd.name }));
    }

    case 'leave': {
      const { names, left } = await deps.leaveGroup(user, cmd.name);
      if (left) return only(leftNow(lang, names[0]), { ...state, offer: null, browse: null });
      if (names.length === 1) return only(onlyAdmin(lang, names[0]));
      if (names.length) return only(say(lang, 'Which one? {names}. Text "leave" and the full name.', { names: names.join(', ') }));
      return only(say(lang, "You're not in a group called {name}.", { name: cmd.name }));
    }
  }
  return null;
}

// Once, when they've just added books: how to show them to friends (Shimon, December 2026). The
// message to forward comes when they ask for it. Not for someone who said they know nobody here.
export const inviteNudge = (user, deps, state) => (state.knows_nobody || state.invite_nudged || !deps.friendInvite ? null
  : say(user.lang, 'Want your friends to see your books? Reply "invite" and I\'ll write a message you can forward.'));
