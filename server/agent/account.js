// The rest of what the website shows someone about their own account, as an answer in the chat:
// "do I have any borrow requests?", "what have I asked for?", "what are my settings?". The
// questions about books, loans, groups and friends are in about.js.
//
// Everything that waits for their yes or no can be answered right here: one thing is asked at
// once, several are a numbered list to pick from (state.task, see tasks.js).
//
// Privacy: each of these reads only what belongs to the person asking, as their own pages do.
//
// deps (accountDeps.js):
//   waiting(user)      -> [{ type, id, title, who, due, group, ... }]   type: borrow | more | friend | shelf | invited | join
//   answerWaiting(user, item, yes) -> text      for friend, shelf, invited and join; the others go through doTask
//   openHandovers(user), as in handover.js
//   askedFor(user)     -> [{ title, who, status, more }]     requests they sent; status: pending | approved | rejected
//   waitlists(user)    -> { mine: [{ title, names }], on: [titles] }
//   invitesLeft(user)  -> a number, or null when there's no limit
//   settings(user)     -> { name, username, email, channel, language, area, sharing, reminders, summary, newBooks, pickup, partner }
//   ratings(user)      -> { count, average, always_on_time }
//   plan(user)         -> { billing, plan, groups, limit }
//   deposits(user)     -> [{ title, amount, who, status }], myCard(user) -> { brand, last4 } or null
import { emailKit } from '../shared/emailLanguage.js';
import { say, sayN } from './lang.js';

export const ACCOUNT_TOPICS = ['requests', 'waiting', 'asked_for', 'my_titles', 'not_lending', 'waitlists', 'invites', 'settings', 'my_link', 'ratings', 'plan', 'deposits'];

const MOST = 30;
const PICK = 9;
const short = (t) => String(t).split(':')[0].trim();

const TEXT = {
  borrow: '{name} wants to borrow {title}.',
  more: '{name} wants to keep {title} until {date}.',
  friend: '{name} wants to be your friend on Shelf.',
  shelf: "{name} wants to share one shelf with you. You'd both see all your books, and either of you could add, lend and remove them. Friends and groups of either of you would see the books of both, with your names and area.",
  invited: "You're invited to join {group}.",
  join: '{name} wants to join {group}.',
};
const describe = (lang, i) => say(lang, TEXT[i.type], {
  name: say(lang, i.who || 'A member'), title: short(i.title || ''), group: i.group || '',
  date: i.due ? emailKit(lang).formatDate(String(i.due).slice(0, 10), { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '',
});

// One thing that waits for them, as a question. Their yes or no is read in tasks.js.
export const askItem = (lang, item) => [
  describe(lang, item),
  say(lang, item.type === 'borrow' ? 'Would you like to lend it? Reply yes or no.' : 'Reply yes or no.'),
  item.stranger ? say(lang, 'To ask for a deposit first, reply "deposit".') : '',
].filter(Boolean).join(' ');

const rowsOf = (lang, rows) => [...rows.slice(0, MOST), rows.length > MOST ? say(lang, 'And {count} more.', { count: rows.length - MOST }) : ''];

async function waitingFor(user, all, deps, state) {
  const { lang } = user;
  const [everything, handovers, deposits] = await Promise.all([deps.waiting(user), deps.openHandovers?.(user) || [], all ? deps.deposits(user) : []]);
  const items = all ? everything : everything.filter((i) => ['borrow', 'more'].includes(i.type));
  const more = [
    ...handovers.filter((h) => h.role === 'lender').slice(0, PICK).map((h) => say(lang, 'You said yes to {name} for {title}, and it still has to change hands.', { name: say(lang, h.who), title: short(h.title) })),
    ...deposits.filter((d) => d.status === 'requested' && d.role === 'borrower').map((d) => say(lang, 'To borrow {title}, save a card for the deposit: text "card".', { title: short(d.title) })),
  ];
  const reply = (task, ...lines) => ({ kind: 'task', state: { ...state, offer: null, browse: null, naming_group: false, task }, replies: [lines.filter(Boolean).join('\n')] });
  if (!items.length) {
    return reply(null, all ? (more.length ? '' : say(lang, 'Nothing is waiting for your answer right now.')) : say(lang, 'No borrow requests are waiting for your answer right now.'), ...more);
  }
  // What they're asked comes last, so it's clear what a yes would answer.
  if (items.length === 1) return reply({ step: 'answer', item: items[0] }, ...more, askItem(lang, items[0]));
  return reply({ step: 'pick', asked: { kind: 'answer' }, books: items.slice(0, PICK) }, ...more,
    say(lang, '{count} things are waiting for your answer:', { count: items.length }),
    ...items.slice(0, PICK).map((i, n) => `${n + 1}. ${describe(lang, i)}`),
    items.length > PICK ? say(lang, 'And {count} more.', { count: items.length - PICK }) : '',
    say(lang, 'Reply with a number to answer it.'));
}

const ANSWERS = { pending: 'waiting for an answer', approved: 'said yes', rejected: 'said no' };
const DEPOSIT = {
  requested: 'waiting for a card', saved: 'card saved, nothing charged', active: 'nothing charged', claimed: 'reported as not returned',
  disputed: 'being looked into', charging: 'being charged', charged: 'charged', charge_failed: "the charge didn't go through",
};
const CHANNEL = { both: 'WhatsApp and email', whatsapp: 'only WhatsApp', email: 'only email' };

export async function handleAccount(user, topic, deps, state) {
  const { lang } = user;
  const answer = (...lines) => ({ kind: 'about', state, replies: [lines.flat(2).filter(Boolean).join('\n')] });

  if (topic === 'requests' || topic === 'waiting') return waitingFor(user, topic === 'waiting', deps, state);

  if (topic === 'asked_for') {
    const asked = await deps.askedFor(user);
    if (!asked.length) return answer(say(lang, "You have no open requests. Tell me a title, and I'll see who has it."));
    return answer(say(lang, "What you've asked for:"), rowsOf(lang, asked.map((r) =>
      `• ${r.more ? say(lang, 'more time for {title}', { title: short(r.title) }) : short(r.title)} (${say(lang, r.who || 'A member')}, ${say(lang, ANSWERS[r.status])})`)));
  }

  if (topic === 'my_titles' || topic === 'not_lending') {
    const mine = await deps.myBooks(user);
    const books = topic === 'my_titles' ? mine : mine.filter((b) => b.status === 'personal');
    if (!mine.length) return answer(say(lang, "You have no books on your shelf yet. Send me a photo of some, covers or backs, and I'll add them."));
    if (!books.length) return answer(say(lang, 'People can ask to borrow every book on your shelf.'));
    return answer(
      topic === 'my_titles' ? sayN(lang, books.length, '📚 You have {count} book on your shelf.', '📚 You have {count} books on your shelf.') : say(lang, "On your shelf, but not for lending:"),
      rowsOf(lang, books.map((b) => {
        const note = b.status === 'checked_out' ? say(lang, b.who || 'A member') : b.hidden ? say(lang, 'only you see it') : b.taken ? say(lang, 'being read') : b.status === 'personal' ? say(lang, "you're reading it") : '';
        return `• ${short(b.title)}${note ? ` (${note})` : ''}`;
      })));
  }

  if (topic === 'waitlists') {
    const { mine, on } = await deps.waitlists(user);
    if (!mine.length && !on.length) return answer(say(lang, "Nobody is on a waitlist for your books, and you aren't on one either."));
    return answer(
      mine.length ? [say(lang, 'Waiting for your books:'), rowsOf(lang, mine.map((b) => `• ${short(b.title)} (${b.names.map((n) => say(lang, n || 'A member')).join(', ')})`))] : [],
      on.length ? say(lang, "You're on the waitlist for: {titles}.", { titles: on.map(short).join(', ') }) : '');
  }

  if (topic === 'invites') {
    const left = await deps.invitesLeft(user);
    return answer([
      left === null ? say(lang, 'You can invite as many friends as you like.')
        : left ? sayN(lang, left, 'You have {count} invite left.', 'You have {count} invites left.')
          : say(lang, "You've used all your invites for now. Friends who are already on Shelf can still connect with you, and new people join the waitlist."),
      left === 0 ? '' : say(lang, 'Text "invite" for a message to forward.'),
    ].filter(Boolean).join(' '));
  }

  // "What's the link to my shelf?"
  if (topic === 'my_link') {
    const [url, { username }] = await Promise.all([deps.signInLink(user), deps.settings(user)]);
    return { ...answer(
      say(lang, "Here's your shelf on the web (the link signs you in, so don't share it): {url}", { url }),
      username ? say(lang, 'To show your shelf to others: {url}', { url: `shelf.is/shelf/${username}` }) : '',
    ), kind: 'link' };
  }

  if (topic === 'settings') {
    const s = await deps.settings(user);
    const on = (yes) => say(lang, yes ? 'on' : 'off');
    const none = say(lang, 'not set');
    return answer(
      say(lang, 'Name: {value}', { value: s.name || none }),
      s.username ? say(lang, 'Shelf link: {value}', { value: `shelf.is/shelf/${s.username}` }) : '',
      say(lang, 'Email: {value}', { value: s.email || none }),
      say(lang, 'Neighborhood or town: {value}', { value: s.area || none }),
      say(lang, 'Borrow requests and due dates: {value}', { value: say(lang, CHANNEL[s.channel]) }),
      say(lang, 'Language of the website and emails: {value}', { value: s.language || none }),
      say(lang, 'Sharing your books with your groups: {value}', { value: on(s.sharing) }),
      say(lang, 'Sharing your books with readers near you: {value}', { value: on(s.nearby) }),
      s.partner ? say(lang, 'You share one shelf with {name}.', { name: s.partner }) : '',
      say(lang, 'Reading reminders: {value}', { value: on(s.reminders) }),
      say(lang, 'Weekly reading summary: {value}', { value: on(s.summary) }),
      say(lang, 'Weekly list of new books: {value}', { value: on(s.newBooks) }),
      s.pickup ? say(lang, 'I also remember a place for picking up your books. You can see it on your Profile page.') : '',
      say(lang, 'You can change these on your Profile page on shelf.is, or by telling me about reminders, lists and your neighborhood.'),
    );
  }

  if (topic === 'ratings') {
    const r = await deps.ratings(user);
    if (!r.count) return answer(say(lang, "Nobody has rated you yet. After a loan, you and the other person can rate each other on shelf.is."));
    return answer(sayN(lang, r.count, '⭐ {average} out of 5, from {count} review.', '⭐ {average} out of 5, from {count} reviews.', { average: r.average.toFixed(1) }),
      r.always_on_time ? say(lang, 'You always return books on time.') : '');
  }

  if (topic === 'plan') {
    const p = await deps.plan(user);
    if (!p.billing) return answer(say(lang, 'Everything on Shelf is free for you.'));
    return answer(p.plan === 'plus' ? say(lang, "You're on Shelf Plus, so you can run as many groups as you like. You can manage it on your Profile page on shelf.is.")
      : say(lang, "You're on the free plan. Groups you run: {groups} of {limit}. Joining groups is always free.", { groups: p.groups, limit: p.limit }));
  }

  const [deposits, card] = await Promise.all([deps.deposits(user), deps.myCard?.(user)]);
  const saved = card ? say(lang, 'Your saved card ends in {last4}. To change or remove it, text "card".', { last4: card.last4 }) : say(lang, 'You have no saved card. To save one, text "card".');
  if (!deposits.length) return answer(say(lang, 'You have no open deposits.'), saved);
  return answer(say(lang, 'Your deposits:'), rowsOf(lang, deposits.map((d) => `• ${short(d.title)}: ${d.amount} (${say(lang, d.who || 'A member')}, ${say(lang, d.damage && d.status === 'claimed' ? 'reported as damaged' : DEPOSIT[d.status])})`)), saved);
}
