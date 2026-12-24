// Getting started with other people, all inside the chat: joining through a friend's or a
// group's link, seeing what can be borrowed, and inviting others.
//
//   Join K7QP2MX4               what an invite link sends (see functions/shared/invites.ts)
//   books / more                what friends and groups have to lend, five at a time
//   invite                      a message to forward to friends
//   start a group for <name>    a lending group, and a message to drop in the group chat
//   invite to <group>           that group's message again
//   friends / remove <name> / leave <group> / undo
//
// deps (inviteDeps.js): joinByCode, availableBooks, friendInvite, groupInvite, startGroup,
//   undoJoin, removeFriend, leaveGroup, people, and signInLink for the plan page.
import { readJoinCode } from '../shared/invites.js';

const PAGE = 5;
const HI = "I'm Dewey 🤓, your Shelf librarian.";
const PHOTO = "To share your own books, lay about 6 face down so the barcodes show, and send me a photo (in HD).";
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortTitle = (t) => { const s = String(t).split(':')[0].trim(); return s.length > 60 ? `${s.slice(0, 59)}…` : s; };

const cleanName = (s) => String(s || '').trim().replace(/^["“'‘]+|["”'’.!?]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

const START_GROUP = /^(?:(?:i want to|i'd like to|can you|let's|please)\s+)?(?:start|create|make|open|set up)\s+(?:a|an|the|my|our)?\s*(?:new\s+)?(?:(?:book|lending|reading)\s+)?(?:group|club)\b[\s:,-]*(?:(?:for|called|named)\b\s*)?(.*)$/i;
const BOOKS = /^(?:(?:show me |see |browse )?(?:(?:the|all|available) )*books|browse|what(?:'s| is) available|(?:what|which) books (?:are|can|do).*|what can i borrow|show me what(?:'s| is) available)[?.! ]*$/i;
const INVITE = /^(?:(?:how (?:do|can) i|i want to|can i)\s+)?(?:invite|add (?:a )?friends?)(?:\s+(.*?))?[?.!]*$/i;

export function readCommand(text, state = {}) {
  const t = String(text || '').trim();
  if (!t) return null;
  const code = readJoinCode(t);
  if (code) return { type: 'join', code };
  let m;
  if ((m = t.match(START_GROUP))) return { type: 'start_group', name: cleanName(m[1]) };
  if (BOOKS.test(t)) return { type: 'books' };
  if (/^(?:more|next|show more|more books)[.! ]*$/i.test(t) && state.browse) return { type: 'more' };
  if (/^(?:new|reset) (?:my )?(?:invite )?link[.! ]*$/i.test(t)) return { type: 'invite', reset: true };
  if (/^group (?:link|invite)[.! ]*$/i.test(t)) return { type: 'invite_group', name: '' };
  if ((m = t.match(INVITE))) {
    const to = (m[1] || '').match(/^(?:.*\s)?to\s+(?:the\s+|my\s+)?(.+)$/i);
    const name = cleanName(to?.[1]);
    return name && !/^shelf$/i.test(name) ? { type: 'invite_group', name } : { type: 'invite' };
  }
  if (/^undo[.! ]*$/i.test(t) && state.last_join) return { type: 'undo' };
  if (/^(?:my )?(?:friends|groups|friends and groups)[?.! ]*$/i.test(t)) return { type: 'people' };
  if ((m = t.match(/^(?:remove|unfriend|להסיר(?: את)?)\s+(\D.*)$/i))) return { type: 'remove', name: cleanName(m[1]) };
  if ((m = t.match(/^leave\s+(?:the\s+)?(.+)$/i))) return { type: 'leave', name: cleanName(m[1]) };
  // The answer to "What should the group be called?"
  if (state.naming_group) {
    return /^(?:no|nope|cancel|never ?mind|stop)[.! ]*$/i.test(t) ? { type: 'cancel_group' } : { type: 'start_group', name: cleanName(t) };
  }
  return null;
}

// The next few books they can borrow. Numbers carry on from page to page, and every book
// shown stays on offer, so "3" still works after "more".
async function browse(user, scope, deps, state, { shown = [] } = {}) {
  const { total, books, alone } = await deps.availableBooks(user, scope);
  const seen = new Set(shown.map((b) => b.book_id));
  const page = books.filter((b) => !seen.has(b.book_id)).slice(0, PAGE);
  const options = [...shown, ...page];
  const left = books.filter((b) => !seen.has(b.book_id)).length - page.length;
  if (!page.length) return { total, alone, state: { ...state, browse: null }, lines: [] };
  const lines = page.map((b, i) => {
    const from = scope.friend ? '' : ` (${b.owner}${!scope.group && b.group_name ? `, ${b.group_name}` : ''})`;
    return `${shown.length + i + 1}. ${shortTitle(b.title)}${b.author ? ` by ${b.author}` : ''}${from}`;
  });
  lines.push(`Reply with a number and I'll ask to borrow it${left > 0 ? `, or "more" for ${left} more` : ''}.`);
  return { total, alone, lines, state: { ...state, browse: { scope }, offer: { kind: 'borrow', options, browse: true } } };
}

const forward = (state, first, message) => ({ state, replies: [first, message] });

async function join(user, code, isNew, deps, state) {
  const r = await deps.joinByCode(user, code);
  const hello = isNew ? `Hi${user.full_name ? ` ${user.full_name.split(' ')[0]}` : ''}, ${HI}` : '';
  const say = (...parts) => parts.filter(Boolean).join('\n\n');
  if (r.kind === 'self') return { state, replies: ["That's your own invite link 🙂 Forward it to a friend, and you'll be connected when they press send."] };
  if (r.kind === 'removed') return { state, replies: [say(hello, `You can't join ${r.name} with this link. Ask one of its admins to add you.`)] };
  if (r.kind === 'invalid') return { state, replies: [say(hello, "That invite link doesn't work anymore. Ask for a new one.", isNew ? PHOTO : '')] };

  const scope = r.kind === 'friend' ? { friend: r.email } : { group: { id: r.id, name: r.name } };
  const seen = await browse(user, scope, deps, { ...state, naming_group: false, last_join: r.undo || state.last_join });
  const undo = r.already ? '' : ' Reply "undo" if that\'s a mistake.';
  let intro, count;
  if (r.kind === 'friend') {
    intro = `You and ${r.name} are ${r.already ? 'already ' : ''}connected${r.already ? '.' : ", so you can see each other's books."}${undo}`;
    count = seen.total ? `📚 ${r.name} has ${plural(seen.total, 'book')} you can borrow:` : `${r.name} has no books to lend yet.`;
  } else {
    intro = `You're ${r.already ? 'already ' : ''}in ${r.name}, with ${plural(r.members, 'member')}.${r.already ? '' : ' They can see your name and your books. Your number is only shown to someone you ask to borrow from.'}${undo}`;
    count = seen.total ? `📚 ${plural(seen.total, 'book')} you can borrow:` : 'Nobody has added books yet, so you can be the first.';
  }
  const replies = [say(hello, intro, [count, ...seen.lines].join('\n'))];
  if (!r.already) replies.push(PHOTO);
  return { state: seen.state, replies };
}

async function inviteFriends(user, deps, state, reset = false) {
  const { message } = await deps.friendInvite(user, { reset });
  return forward(state, `${reset ? 'Your old link no longer works. ' : ''}Forward this next message to your friends. When someone presses send, you two are connected.\n\nFor a whole group chat, text me "start a group for" and its name.`, message);
}

const groupReady = (name) => `Forward this next message to the group chat. Anyone who taps it joins ${name} right away, and can see what everyone has to lend.`;

export async function handleCommand(user, cmd, deps, before, { isNew = false } = {}) {
  const state = { ...before, naming_group: false };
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
      if (r.lines.length) return only([more ? '' : `📚 ${plural(r.total, 'book')} you can borrow:`, ...r.lines].filter(Boolean).join('\n'), r.state);
      if (more) return only("That's all of them.", { ...r.state, offer: state.offer });
      if (r.alone) {
        const { message } = await deps.friendInvite(user);
        return forward(state, "You're not connected to anyone yet. Forward this next message to your friends, and you'll see their books as they join.", message);
      }
      return only('Nobody you know has a book free to lend right now. Text "invite" to bring in more friends.');
    }

    case 'invite':
      return inviteFriends(user, deps, state, cmd.reset);

    case 'invite_group': {
      const r = await deps.groupInvite(user, cmd.name);
      if (r.message) return forward(state, groupReady(r.name), r.message);
      if (r.off) return only(`The join link for ${r.name} is turned off. You can turn it back on from the group's page on shelf.is.`);
      if (r.notAdmin) return only(`Only an admin of ${r.name} can invite people to it.`);
      if (r.choose) return only(`Which group? Text "invite to" and its name:\n${r.choose.map((n) => `• ${n}`).join('\n')}`);
      return only(`You don't run a group${cmd.name ? ` called ${cmd.name}` : ''}. Text "start a group for" and a name to make one.`);
    }

    case 'start_group': {
      if (!cmd.name) return only('What should the group be called?', { ...state, naming_group: true });
      const r = await deps.startGroup(user, cmd.name);
      if (r.limit) {
        const link = deps.signInLink ? await deps.signInLink(user, '/plan').catch(() => null) : null;
        return only(`The free plan includes one group you run. Shelf Plus ($4 a month) has no limit${link ? `: ${link}` : '.'}`);
      }
      return forward(state, `✓ ${r.name} is ready. ${groupReady(r.name)}`, r.message);
    }

    case 'cancel_group':
      return only('OK, no new group.');

    case 'undo': {
      const undone = await deps.undoJoin(user, state.last_join);
      const { name, kind } = state.last_join;
      if (!undone) return only(`You're the only admin of ${name}. Make someone else an admin on shelf.is first.`);
      return only(kind === 'friend' ? `✓ You and ${name} are no longer connected.` : `✓ You've left ${name}.`,
        { ...state, last_join: null, offer: null, browse: null });
    }

    case 'people': {
      const { friends, groups } = await deps.people(user);
      if (!friends.length && !groups.length) return inviteFriends(user, deps, state);
      return only([
        friends.length ? `Friends: ${friends.join(', ')}.` : 'No friends yet.',
        groups.length ? `Groups: ${groups.join(', ')}.` : '',
        'Text "invite" to add people, "remove" and a friend\'s name, or "leave" and a group\'s name.',
      ].filter(Boolean).join('\n'));
    }

    case 'remove': {
      const names = await deps.removeFriend(user, cmd.name);
      if (names.length === 1) return only(`✓ You and ${names[0]} are no longer connected.`, { ...state, offer: null, browse: null });
      if (names.length) return only(`Which one? ${names.join(', ')}. Text "remove" and the full name.`);
      return only(`You're not connected to anyone called ${cmd.name}.`);
    }

    case 'leave': {
      const { names, left } = await deps.leaveGroup(user, cmd.name);
      if (left) return only(`✓ You've left ${names[0]}.`, { ...state, offer: null, browse: null });
      if (names.length === 1) return only(`You're the only admin of ${names[0]}. Make someone else an admin on shelf.is first.`);
      if (names.length) return only(`Which one? ${names.join(', ')}. Text "leave" and the full name.`);
      return only(`You're not in a group called ${cmd.name}.`);
    }
  }
  return null;
}

// Once, after their first books are in: the moment to bring in friends.
export async function inviteNudge(user, deps, state) {
  if (state.invite_nudged || !deps.friendInvite) return null;
  const { message } = await deps.friendInvite(user);
  return {
    state: { ...state, invite_nudged: true },
    replies: ['Want to see what your friends have? Forward this next message to them.\n\nFor a whole group chat, text me "start a group for" and its name.', message],
  };
}
