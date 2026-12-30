// One shelf for two people who live together: "share my shelf with Dana", "Dana and I want one
// shelf", "stop sharing". What sharing means is in functions/shared/household.ts.
//
// "How does it work?" is answered by aboutSharing.
//
// He explains what the other one gets to see and asks for a yes before anything is sent, and
// nothing is shared until they said yes too: with the buttons on his message to them, or when
// they ask what is waiting for them (account.js).
//
// deps (taskDeps.js):
//   contacts(user), as in tasks.js
//   shelfSharing(user)           -> { partner: { name }, sent: { name }, received: [{ id, name }] }
//   changeSharing(user, action, id) -> the same, with `result` and `name`; throws when it can't
import { say } from './lang.js';
import { warm } from './cheer.js';
import { askItem } from './account.js';
import { guessPeople, sameName } from './tasks.js';

export const SHARING = ['share_shelf', 'stop_sharing'];
const PAGE = 9;

const out = (state, task, ...replies) => ({ kind: 'task', state: { ...state, offer: null, browse: null, naming_group: false, task }, replies: [replies.flat().filter(Boolean).join('\n')] });
const nameFor = (p) => p.name || p.address;

// "How does a shared shelf work?", "where do I share a shelf with my wife?": what it does and where
// to find it, for someone who already shares one and for someone who doesn't yet.
export async function aboutSharing(user, deps, state) {
  const { lang } = user;
  const now = await deps.shelfSharing(user).catch((e) => { console.error('agent about sharing', e.message); return null; });
  // Someone asked them first: that question says what a yes would share.
  if (!now?.partner && now?.received?.length) return startSharing(user, { kind: 'share_shelf' }, deps, state);
  const name = now?.partner?.name;
  const lines = name ? [
    say(lang, "You share one shelf with {name}. You both see all your books, and either of you can add, lend and remove them. When someone asks to borrow one, you both hear about it, and whoever says yes handles that loan. Friends and groups of either of you see the books of both. Hidden books, the page you're on and our chats stay private.", { name }),
    say(lang, 'On the website it\'s on My shelf: press "Shared with {name}" under the title. If you want to stop, just tell me, and each of you keeps the books you added.', { name }),
  ] : [
    say(lang, "Two people who live together, such as a couple, can have one shelf on Shelf. You'd both see all your books, and either of you could add, lend and remove them. Friends and groups of either of you would see the books of both, with your names and area. Hidden books, the page you're on and our chats stay private."),
    now?.sent ? say(lang, "You asked {name} to share a shelf, and they haven't answered yet.", { name: now.sent.name })
      : say(lang, 'To start, write "share my shelf with" and their name. On the website it\'s on My shelf: press the three dots, then "Share with someone at home". You need to be friends on Shelf first, and nothing is shared until they say yes.'),
  ];
  return { kind: 'explain', state, replies: [lines.join('\n\n')] };
}

export async function startSharing(user, { kind, person = '' }, deps, state) {
  const { lang } = user;
  const now = await deps.shelfSharing(user);
  if (kind === 'stop_sharing') {
    if (!now.partner && !now.sent) return out(state, null, say(lang, "You don't share a shelf with anyone."));
    const name = (now.partner || now.sent).name;
    return out(state, { step: 'confirm', asked: { kind, waiting: !now.partner }, vars: { name } },
      now.partner ? say(lang, 'Stop sharing a shelf with {name}? Each of you keeps the books you added.', { name }) : say(lang, "{name} hasn't answered yet. Take back your invitation to share a shelf?", { name }),
      say(lang, 'Reply yes or no.'));
  }
  if (now.partner) return out(state, null, say(lang, 'You already share a shelf with {name}. Just tell me if you want to stop.', { name: now.partner.name }));
  // They were asked first, so a yes or no to that is what's missing.
  const asking = now.received.find((r) => !person || sameName(person, r.name));
  if (asking) {
    const item = { type: 'shelf', id: asking.id, title: '', who: asking.name };
    return out(state, { step: 'answer', item }, askItem(lang, item));
  }
  if (now.sent && (!person || sameName(person, now.sent.name))) return out(state, null, say(lang, "You asked {name} to share a shelf, and they haven't answered yet.", { name: now.sent.name }));

  const friends = (await deps.contacts(user)).filter((p) => p.friend && p.joined && nameFor(p));
  const named = person ? friends.filter((p) => sameName(person, p.name)) : [];
  const found = named.length ? named : person ? guessPeople(person, friends) : [];
  if (found.length === 1) return ask(user, found[0], state, !named.length);
  if (person && !found.length) {
    return out(state, null, say(lang, "I don't see {name} among your friends on Shelf.", { name: person }), first(lang));
  }
  const people = (found.length ? found : friends).slice(0, PAGE);
  if (!people.length) return out(state, null, first(lang));
  return out(state, { step: 'person', asked: { kind }, people, others: friends.filter((p) => !people.includes(p)) },
    say(lang, 'Who do you want to share your shelf with?'), people.map((p, i) => `${i + 1}. ${nameFor(p)}`), say(lang, 'Reply with a number.'));
}

const first = (lang) => `${say(lang, 'You can share a shelf with someone once the two of you are friends on Shelf.')} ${say(lang, 'Text "invite" for a message to forward.')}`;

function ask(user, to, state, guessed = false) {
  const { lang } = user;
  const vars = { name: nameFor(to) };
  return out(state, { step: 'confirm', asked: { kind: 'share_shelf', guessed }, to: { id: to.id }, vars },
    guessed && say(lang, 'Did you mean {name}?', vars),
    say(lang, "Ask {name} to share one shelf with you? You'd both see all your books, and either of you could add, lend and remove them. Friends and groups of either of you would see the books of both, with your names and area. Hidden books, the page you're on and our chats stay private.", vars),
    say(lang, 'Reply yes or no.'));
}

// The answer to one of the questions above (readTask in tasks.js).
export async function answerSharing(user, answer, deps, state, task) {
  const { lang } = user;
  const { kind, waiting } = task.asked;
  if (answer.no) return out(state, null, say(lang, "OK, I'll leave it as it is."));
  if (answer.other) return startSharing(user, { kind }, deps, state);
  if (answer.person) return startSharing(user, { kind, person: answer.person }, deps, state);
  if (answer.item) return answer.item.id ? ask(user, answer.item, state) : out(state, null, first(lang));
  try {
    if (kind === 'stop_sharing') {
      await deps.changeSharing(user, waiting ? 'cancel' : 'stop');
      return out(state, null, waiting ? say(lang, '✓ I took your invitation back.') : say(lang, '✓ You no longer share a shelf with {name}. The books you added are still on yours.', task.vars));
    }
    const { result } = await deps.changeSharing(user, 'invite', task.to.id);
    return out(state, null, result === 'accepted' ? shared(lang, task.vars.name) : say(lang, "✓ I asked {name}. You'll share a shelf as soon as they say yes.", task.vars));
  } catch (e) {
    console.error('agent share shelf', kind, e.message);
    return out(state, null, sorry(lang, e));
  }
}

const shared = (lang, name) => warm(lang, say(lang, '✓ You and {name} share one shelf now. Whatever either of you adds is on it.', { name }), 'friends');
const sorry = (lang, e) => (e.status === 409 ? say(lang, 'That didn\'t work, because one of you already shares a shelf with someone else.')
  : e.status === 404 ? say(lang, "I can't find that request anymore.") : say(lang, "Sorry, that didn't work. Try again in a minute."));

// "shelf:accept:<id>" -> { action, id }
export function shelfButton(payload) {
  const m = String(payload || '').match(/^shelf:(accept|decline):([\w-]+)$/);
  return m ? { action: m[1], id: m[2] } : null;
}

// shelfPartner checks who is answering.
export async function handleShelfButton({ user, contact: { lang } }, { action, id }, { invoke }) {
  try {
    const { data } = await invoke('shelfPartner', { action, id }, { actorEmail: user.email });
    return [action === 'accept' ? shared(lang, data.name) : say(lang, 'OK, your shelves stay separate.')];
  } catch (e) {
    console.error('agent shelf button', action, e.message);
    return [sorry(lang, e)];
  }
}
