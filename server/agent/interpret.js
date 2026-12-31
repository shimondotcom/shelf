// Reads a free-form reply to the "not sure about these" list: typed in any language,
// or transcribed from a voice note. "Yes, and the second one is Pirkei Avot by
// Steinsaltz, the Pirkei Avot is a second copy" -> structured actions.
import { transcript } from './talk.js';
import { invokeLLM } from '../llm.js';
import { TOPICS } from './about.js';
import { LANGS } from './language.js';
import { LEND_ASK } from './addBook.js';

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'number' },
          action: { type: 'string', enum: ['add', 'skip', 'rename'] },
          title: { type: 'string' },
          author: { type: 'string' },
        },
        required: ['n', 'action', 'title', 'author'],
      },
    },
    rest: { type: 'string', enum: ['add', 'skip', 'leave'] },
    second_copies: { type: 'array', items: { type: 'string' } },
  },
  required: ['items', 'rest', 'second_copies'],
};

export async function interpretReply(text, pending, dupes, { llm = invokeLLM } = {}) {
  const listed = pending.map((p, i) =>
    p.match ? `${i + 1}. Our guess: "${p.match.title}"${p.match.author ? ` by ${p.match.author}` : ''}` : `${i + 1}. Unidentified, the text we could read: "${p.guess.visible_text || p.guess.title}"`);
  const prompt = `You help someone add books to their library by text message. We showed them books we weren't sure about:
${listed.join('\n') || '(none)'}

Books we skipped because they are already in their library:
${dupes.map((d) => `- ${d.title}`).join('\n') || '(none)'}

Their reply (typed or transcribed from a voice note, any language):
"""${text}"""

Work out what they want:
- items: for each numbered book they mention, "add" (our guess is right), "skip" (leave it out), or "rename" (they told you what it really is: put the title and author they gave, in the book's own language)
- rest: what to do with numbered books they didn't mention: "add" if they said yes to everything else, "skip" if they said no to everything else, otherwise "leave"
- second_copies: titles from the skipped list that they clearly say they own another copy of, to add anyway; "yes" or "both" doesn't say that
They may number their answer their own way, or leave one out: when they name a book, n is our number for that book, whatever number they put.
They may refer to books by position ("the second one", "the last one") or by name. Use "" for unused title and author.`;
  return llm({ prompt, response_json_schema: SCHEMA });
}

// Their answer to the numbered list of books read from a photo of their shelf (shelfPhoto.js),
// when it isn't one of the set phrases: "all of them except the Harari and the last two".
const SHELF_SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string', enum: ['add', 'only', 'none', 'fix', 'which', 'other'] },
    numbers: { type: 'array', items: { type: 'number' } },
    fixes: { type: 'array', items: { type: 'object', properties: { n: { type: 'number' }, title: { type: 'string' }, author: { type: 'string' } }, required: ['n', 'title', 'author'] } },
  },
  required: ['answer', 'numbers', 'fixes'],
};
export async function interpretShelf(text, books, { added = false, llm = invokeLLM } = {}) {
  const prompt = `Someone sent a photo of their bookshelf to add the books to their library. We listed what we read on the spines:
${books.map((b, i) => `${b.n || i + 1}. ${b.title}${b.author ? `, ${b.author}` : ''}`).join('\n')}

${added ? 'They said yes, and these books are on their shelf now. They can still correct one or have it taken off.' : 'We asked them to say yes to add them all, and told them they can correct mistakes now or afterwards. When they only say what is wrong, the others are added too.'}

Their message (typed or transcribed from a voice note, any language):
"""${text}"""

answer:
${added ? '- "add": they correct one or more of these books, or want some of them off their shelf. numbers: the ones to take off, [] if none' : '- "add": they want the books added, all of them or all but some, or they only say what is wrong with some. numbers: the ones to leave out, [] if none'}
- "only": they want just some of them added. numbers: those
- "none": they want none of them added
- "fix": they correct something and also ask to wait with adding the others
- "which": they say there are mistakes, or that they want to fix something, but not which books${added ? '' : ', and they do not say yes'}
- "other": anything else: a question, thanks without a yes, a book that isn't on the list, something they do with a listed book (they lent it to someone, are reading it, got it back), or another subject
They may mean a book by its number, its place ("the last one") or its name or author. numbers is [] for "none", "fix", "which" and "other".
fixes: for each listed book they say is really another one, its number with the title and author they gave (author "" if they didn't say), with every answer. When only the author was wrong, keep the title from the list. A book they call wrong without saying what it is goes in numbers, not here.`;
  return llm({ prompt, response_json_schema: SHELF_SCHEMA });
}

// What does a message (typed, or a transcribed voice note) want? Ordinary sentences, in any
// language: "hey dewey do any of my friends have that Kahneman book about thinking", "gave
// dana the book yesterday". Only the message is sent, never anyone's books or names.
const INTENTS = {
  find_book: 'they want to find, borrow or read one specific book (who has it, does anyone have it, they want it), also when they only half remember or describe it ("the book about letters from the Rebbe or something"), or add what else they remember about it',
  browse: 'they want to see which books they could borrow, without naming one',
  recommend: 'they want a suggestion of what to read, by mood, subject, length, taste or likeness to another book ("something funny", "a book about whales", "what is closest to that subject", "what should I read next"), or want to get back to books after talking about something else',
  popular: 'they ask which books are the most popular, most borrowed or most read on Shelf, or what the most popular book is without saying where. Not this: bestsellers of one kind, country or time, or any other question about them, which is "chat"',
  bad_picks: 'they do not like the books Dewey suggested ("your recommendations are not good", "none of these")',
  book_price: 'they ask what a book is worth, what it costs or sells for, new or second-hand, or what they could ask for it ("how much is this worth?", "what could I sell these for?")',
  get_copy: 'they ask where or how they can get or buy a copy of a book ("where can I get this?", "is it sold in Israel?")',
  wish: 'they want to be told later, when someone they know has or adds a specific book',
  my_wishes: 'they ask which books Dewey is looking out for on their behalf, or what is on their "Want to read" list or among the books they starred',
  forget_wish: 'they no longer want to be told about a book they asked Dewey to look out for, or want a book off their "Want to read" list',
  invite: 'they want to add or invite friends, or people to a group they are in, or its link (then set group_name). Naming a group right after they were given an invitation, or asking for the invitation "for it", is this too ("I meant to the book club")',
  start_group: 'they want to set up a lending group or book club for several people',
  question: 'they ask about their own books or loans, groups, friends, requests, waitlists, invites, settings, ratings, plan or deposits, or how many books or new people Shelf has (see topic)',
  lend: 'they say they gave or lent one of their books to someone, or want it recorded as lent',
  picked_up: 'they say they now have a book they had asked to borrow: they picked it up, or its owner gave it to them',
  add_book: 'they name one or more books of their own to put on their shelf or that others may borrow ("add Dune to my shelf", "I have Middlemarch", "you can lend my Sapiens"), or want to add books. Not this: a book they already gave to someone, which is "lend"',
  no_books: 'they say they have no paper books of their own, or none they could lend ("I only read e-books", "all my books are at my parents"). Not this: they do not want to lend them, or want to borrow one',
  got_back: 'they say someone returned a book of theirs',
  gave_back: 'they say they themselves returned a book they had borrowed',
  give_time: 'they let someone keep a book of theirs for longer, or set a later due date for that person',
  ask_time: 'they want to keep a book they borrowed for longer',
  remind: 'they want Dewey to remind or chase someone who has a book of theirs, or who still has to come and pick one up, or complain that it was never returned',
  handover: 'they want to arrange how a book gets from its owner to the person borrowing it, before it has changed hands: meet, leave it somewhere, let someone come and pick it up, pass on an address, a door code or a time, or help coordinating with the other person; or, as the borrower, where or how to get the book (see how and details). Also "it is here", "this is where it is" or "for them to pick up" when the conversation just before was about people waiting for a book of theirs. Not this: the book was already given, which is "lend"',
  cancel_pickup: 'someone they said yes to has not come to pick up a book of theirs, and they want that person\'s request cancelled, now or if they still do not come or answer, or want them told that it will be ("if he doesn\'t pick it up, tell him we\'ll cancel the request in a day", "cancel Dana\'s request, the book has been outside for days"). Not this: only a reminder to come, which is "remind"',
  approve: 'they say yes to someone who asked to borrow a book of theirs, or to keep one longer',
  decline: 'they say no to someone who asked to borrow a book of theirs, or to keep one longer',
  cancel_request: 'they no longer want a book they had asked to borrow and do not have yet, or want to cancel or take back a borrow request they sent ("cancel my request for Dune", "tell Dana I don\'t need the book anymore"). Not this: giving back a book they have, which is "gave_back", or saying no to someone who asked for a book of theirs, which is "decline"',
  remove: 'they want a book taken off their own shelf (sold, lost, given away, added by mistake), or say a book Dewey has just added should not be there ("not that one", "I don\'t own the second one")',
  hide: 'they want to keep a book of theirs on their shelf but not lend it, or keep it private',
  show: 'they want a book they had kept to themselves to be available to borrow again',
  reading: 'they say which book they are reading now, or what page or how far they have got in it (also how many pages it has)',
  finished: 'they say they finished reading a book',
  stop_reading: 'they gave up on a book they were reading, or want Dewey to stop keeping track of it',
  my_week: 'they ask how much they have read this week or lately, for their weekly progress or a summary of their reading, or how it compares with the week before',
  week_on: 'they want that summary of their reading sent to them every week',
  week_off: 'they no longer want the weekly summary of their reading',
  books_off: 'they no longer want the weekly list of new books from friends and groups',
  books_on: 'they want that weekly list of new books sent to them (again)',
  my_reading: 'they ask what they are reading, what page they are on now, how far they are in it or how much is left, or whether Dewey got or saved their page',
  read_now: 'they are about to read for a few minutes, have a moment to read, or ask for a reading challenge',
  nudge: 'they want Dewey to remind them to read or check in with them about their reading, or to change when he does',
  stop_nudge: 'they no longer want the reminders to read, or want Dewey to stop asking about their reading',
  no_reading: 'they say they did not read today, have not read yet, or will read later',
  about_shelf: 'they ask how Shelf or Dewey works: getting started, adding books, groups, cost, privacy, deposits, reminders, alerts, what he can do, or how he learns, is trained or can get better at understanding people',
  language: 'they want Dewey to write in another language, or ask why he writes in the one he does (see language)',
  complaint: 'they say Dewey got something wrong, misunderstood or was not helpful, without saying what they want instead; about books he suggested it is "bad_picks" (asking why he said something is "chat")',
  new_subject: 'they say they are not asking about what Dewey brought up, or want to talk about something else, without saying what ("good, but I am not asking about that"). Nothing went wrong, so it is not a complaint; if they say what they do want, use the intent for that',
  share_shelf: 'they want to have one shelf together with someone they live with, such as their wife, husband or partner: to share a library, join their shelves, or let that person manage their books (see person). Not this: showing friends their books, or sharing a link',
  about_sharing: 'they ask what sharing one shelf with a husband, wife, partner or someone they live with is, whether that is possible, what it does, how it works, how to set it up, or where to find it or see it ("my wife and I both use Shelf, can we have one library?", "how do I find our shared shelf?", "what does sharing a shelf do?"). Not this: asking for it to be done with someone, which is "share_shelf", or one particular detail of it ("does my wife see my hidden books?", "who gets the request?"), which is "about_shelf"',
  stop_sharing: 'they no longer want to share one shelf with that person, or want to separate the shelves again',
  nearby: 'they ask which friends, people, shelves or books are near where they live, or who lives nearby, without naming a book. Not this: the book "closest" to a subject or to what they asked for, or "the closest available to me" when they were talking about a kind of book, which is "recommend"',
  find_readers: 'they say they do not know anyone who uses Shelf or who lives where they are, have just moved, or ask Dewey to connect them with people, readers or Shelf users in their area whom they do not know yet, or for a group they could join there, or ask which groups there are to join. Not this: which of their friends are near, which is "nearby"',
  share_nearby: 'they want readers, neighbors or strangers near them, or anyone at all, to be able to see and borrow their books. Not this: sharing with friends or a group, or one shelf for two',
  stop_nearby: 'they no longer want people nearby whom they do not know to see their books or to be on the map',
  rejoin: 'they left a group on Shelf by mistake or changed their mind, and want to be back in it, or to have their access to it restored',
  bookcases: 'they look for a street bookcase, public bookshelf or street library, where anyone can take or leave a book, near them or in some place (see place). Not this: the books of friends, which is "nearby"',
  set_area: 'they say which neighborhood, town or address they live in or keep their books at, say they moved, or ask what Dewey knows about where they are (see place)',
  forget_area: 'they want Dewey to forget or stop showing where they or their books are',
  forget_address: 'they want Dewey to forget the address, door code or pickup place he remembers for handing over books',
  suggestion: 'they ask Dewey for something that none of the other intents does, or suggest how he or Shelf could be better, or say what he should have done differently',
  chat: 'an ordinary question or small talk that has nothing to do with their own books, their friends or Shelf: what the two of them talked about before, what he remembers about them, the date or time, general knowledge, news, "how are you", "who are you", or the wider book world (new releases, bestsellers, prizes, authors, what a book is about, whether it is any good)',
  forget_chats: 'they want Dewey to forget or delete what they have talked about, or what he remembers about them (not a book or a wish)',
  adult: 'they ask for something pornographic, erotic or sexually explicit. Not this: ordinary romance novels, or an honest question about health, the body or growing up (that is "chat")',
  unread_book: 'they ask which book in a photo they sent Dewey could not read or identify, or why he could not',
  underage: 'they say that they themselves, the person writing, are a child or younger than 18 now. Not this: they have a child or want a book for one, they talk about when they were young, or the number is a page',
  continue: 'they want an earlier message of theirs answered, tried again or taken further, without saying it again: "and?", "so?", "respond to this", "can you answer me", "try again", "any others?" (put what they want in request). Not this: a short "so?" or "and?" about small talk he did answer, which is "chat"',
  thanks: 'they only say thanks, or something friendly that needs no action',
  other: 'anything else, or it makes no sense',
};

const text = { type: 'string' };
const CLASSIFY_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: Object.keys(INTENTS) },
    topic: { type: 'string', enum: [...TOPICS, ''] },
    title: text, author: text, group_name: text, person: text, place: text, since: text, to: text, until: text, time: text, daily: { type: 'boolean' },
    days: { type: 'number' }, page: { type: 'number' }, pages: { type: 'number' }, percent: { type: 'number' },
    add_to_shelf: { type: 'boolean' }, only_friends: { type: 'boolean' }, request: text,
    books: { type: 'array', items: { type: 'object', properties: { title: text, author: text }, required: ['title', 'author'] } },
    which: { type: 'array', items: { type: 'number' } },
    how: { type: 'string', enum: ['pickup', 'meet', ''] }, details: text,
    written_in: { type: 'string', enum: [...LANGS, ''] }, language: { type: 'string', enum: [...LANGS, ''] },
  },
  required: ['intent', 'topic', 'title', 'author', 'group_name', 'person', 'place', 'since', 'to', 'until', 'time', 'daily', 'days', 'page', 'pages', 'percent', 'add_to_shelf', 'only_friends', 'request', 'books', 'which', 'how', 'details', 'written_in', 'language'],
};

export async function classifyMessage(message, { llm = invokeLLM, today = new Date(), asked = '', talk = [], quote = null, checkin = false, added = 0, wrong = '', photo = [] } = {}) {
  const prompt = `A message sent to Dewey, a librarian bot that helps friends lend each other books:
"""${message}"""
${asked && `
It answers Dewey, who had just asked: "${asked}" ${asked === LEND_ASK ? 'A title on its own, or several, is then "add_book". Asking for a book, or whether someone has it, is still "find_book".' : 'A title on its own is then the book they are reading; if they are not reading anything, the intent is "other".'}
`}${checkin ? `
It probably answers Dewey's daily check-in: "Did you read today? If so, tell me your page." Not having read today is "no_reading", even when it begins with "no"; not wanting to be asked is "stop_nudge". A title on its own is the book they are reading.
` : ''}${added ? `
Dewey recently added ${added === 1 ? 'a book' : `${added} books`} of theirs to their shelf, from a photo or a title they sent, and listed ${added === 1 ? 'it' : 'them'} by title.
` : ''}${photo.length ? `
${photo[0] ? `Just before it they sent a photo of ${photo.length === 1 ? 'this book' : 'these books'}: ${photo.join('; ')}. "It", "this" or "these" probably means ${photo.length === 1 ? 'that book' : 'those books'}: title and author are then those of the book (when they mean several, title is "")` : 'It was written under a photo of one or more books, which you cannot see. "It", "this" or "these" means the books in the photo, and title is "" unless they name one'}. A question about what such a book is worth is "book_price", where to get one "get_copy", whether someone has it "find_book", whether it is on their own shelf already "question" with topic "my_book", and anything else about it ("is it good?", "what is it about?") "chat". Only saying what is in the photo, that the books are theirs, or that they want them on Shelf is "add_book".
` : ''}${talk.length ? `
The conversation just before it (his answers in brackets are only described):
${transcript(talk, 'Dewey')}
A follow-up to that ("and tomorrow?", "what else did she write?") is "chat". If they now want one of the books in it from friends, or to add it or be told about it, that is the matching action, and title is that book.
` : ''}${wrong ? `
Dewey took it for "${wrong}" and answered that way, and they told him he missed what they said. Read all of it again and choose what it really asks for.
` : ''}${quote ? `
They sent it as a reply to ${quote.a ? `Dewey's message "${quote.a}", which answered` : 'this earlier message of theirs, or his answer to it:'} "${quote.q}"
` : ''}
It was sent on ${today.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}, ${today.toISOString().slice(0, 10)}.

intent, the one that fits best:
${Object.entries(INTENTS).map(([k, v]) => `- "${k}": ${v}`).join('\n')}
topic, for "question" only, else "":
- "my_books": how many books they have, own, list or offer to lend; also which ones by one author
- "my_titles": which books are on their shelf, a list of them
- "my_book": one particular book of their own: whether they have it on their shelf, or who has their copy
- "lent_out": which or how many of their books other people have now, who has them, when they are due back or whether they are late
- "borrowed": which or how many books they are borrowing from others now, when they must return them, or whether they are late
- "loans": books "on loan", due or late, when it isn't clear whether they mean lent out or borrowed
- "lent_before": how many or which books they have lent out over time, also ones that came back ("how many books did I lend this year?", "who have I lent to before?")
- "borrowed_before": the same for books they borrowed from others
- "my_groups": which or how many groups they are in or run ("what groups am I in?")
- "my_group": one group they are in: who or how many people are in it, who runs it, how many books it has, whether someone is in it, or whether it is public or private ("is my group public?", or "is it public?" when the conversation is about their group). Asking to make it public or private isn't this
- "my_friends": who or how many their friends on Shelf are, whether someone is their friend, or who asked to be
- "requests": whether anyone has asked to borrow a book of theirs or to keep one longer, and who ("do I have any borrow requests?")
- "waiting": what waits for their answer in general: requests, notifications, news, friend requests, invitations to a group, people who want to join their group ("anything I need to do?")
- "asked_for": the borrow requests they sent themselves, and whether someone said yes yet ("did Sam answer?", "what have I asked to borrow?")
- "not_lending": which of their books are hidden, private or not for lending
- "waitlists": who is waiting for a book of theirs, or which waitlists they are on
- "invites": how many invites they have left
- "settings": their own account as it is now: name, username, email address, language, where alerts go, reminders and lists, what they share with groups. Changing one of them isn't this
- "my_link": the link to their own shelf, or to Shelf's website ("what is the link to my shelf?", "where do I see my books online?")
- "ratings": how others rated them, their own score or reviews
- "plan": whether they are on the free plan or Shelf Plus, or pay anything now
- "deposits": deposits they gave or asked for
- "new_people": who or how many people signed up for or joined Shelf itself, today or lately ("any more signups today?"). Joining a group is "my_group"
- "shelf_total": how many books, or how many people sharing books, there are on Shelf altogether
- "open_shelves": how many shelves, or whose areas, are public, on the map or open to everyone nearby ("are those the only public shelves in Israel?", "how many of them are public?"). Their own sharing is "settings", and street bookcases are "about_shelf"
Whether friends or other people have a book is "find_book", and what they could borrow is "browse", not "question". Asking whether something is possible in general is "about_shelf"; asking for it to be done is the matching action. What to read in general is "recommend", which picks from books friends can lend; which books were published, sold or awarded lately is "chat". Already reading a book is "reading"; wanting to read one is "find_book". An action fits only if doing exactly that gives them what they ask for: "my_reading" only tells the book, the page, what is left and the days in a row, and "question" only covers its topics. If they want more than that, such as how much they read in a month or a year, a chart, an export, a schedule or another kind of thing, it is "suggestion", also when put as "can you...". Giving a book back is "gave_back" or "got_back", even if they also finished it.
title and author: the book they mean, as they named it (fix obvious typos; give the real title if they describe a well-known book unambiguously), else "". Words like "it", "the book" or "my book" aren't a title.
person: the name of the other person, as they wrote it, else "". "She" or "my friend" isn't a name.
place: for "set_area" and "bookcases" only, the street, neighborhood, town or address they gave, as they wrote it, else "".
since and to: for "lent_before", "borrowed_before" and "new_people" only, the first and last day of the time they mean, as YYYY-MM-DD ("this year" starts on January 1 and ends today); "" where they set no limit, and for everything else.
group_name: the name they gave the new group, or for "my_group" and "invite" the group they mean, by the name they used for it earlier in the conversation if they now only say "it", else "". "My group" isn't a name.
until: the date a loan should last until, as YYYY-MM-DD, if they named a day or date, else "".
time: the time of day they want to be reminded to read, as HH:MM on a 24-hour clock (a plain "8" is 20:00), else "".
daily: true only if they want that reminder or check-in every day; asking to "check in with me" means every day.
days: how much longer or how long in days, if they gave a length of time instead ("another week" is 7), else 0.
page: the page they are on in the book they are reading, else 0.
pages: how many pages that book has, if they said so, else 0.
percent: how far they are in it, if they said it as a share ("halfway" is 50), else 0.
add_to_shelf: true only if they also ask to add that book to their own shelf or library.
only_friends: for "recommend" and "bad_picks", true if they want only books they can borrow from people they know ("available to me", "from my friends"), else false.
request: for "recommend", what they want to read in one full sentence that makes sense on its own, in their language, with everything they said about it in the conversation: after a talk about octopus books, "the closest available to me?" is "The book closest to the subject of octopuses". A new kind of book replaces the old one, and going back to books after small talk ("back to books") is a fresh start, not about that small talk: "Something good to read". So is a request that comes hours after the conversation, unless it refers back to it. For "bad_picks", the same: the kind of book they had asked for and what was wrong with the ones he chose, but "" if they never said what kind. For "find_book", only when they describe the book rather than name it: everything they said about it, also earlier in the conversation, in one sentence in their language; title is then "", unless you are sure which book it is. For "continue", the earlier request in full, as they would write it if they asked again, in their language: the message they replied to, else the last thing they asked that wasn't really answered. Include anything they add now. "" if there is none, and for every other intent.
books: for "add_book", "book_price" and "get_copy" only, every book they name, each with title and author by the same rules as above (author "" if they didn't say); [] for every other intent.
which: for "remove" only, when they point at the books by their place instead of a title: "the second one" is [2], "the first and the last" is [1, -1], "all of them" is [0]; else [].
how: for "handover" only, "pickup" if the book is to be left somewhere or collected, "meet" if they want to meet, "" if they didn't say, and for every other intent.
details: for "handover" only, what the other person should be told, word for word as they wrote it: the address, place, door code or time ("tell him it's by my door at 5 Oak St, code 1234" is "It's by my door at 5 Oak St, code 1234"). "" if they gave none, and for every other intent. Never add anything.
Their message can be several, sent one after another, a line each: they belong together, and a later line can explain or correct an earlier one. The intent is what they want in the end.
written_in: the language of the sentence they wrote, whatever language a title or name in it is in. "" if the message is only a title or a name, or in a language not listed.
language: for "language" only, the one they want Dewey to write in; if they object to his language without saying which they want, the one their own message is written in. "" if it isn't listed, and for every other intent.`;
  return llm({ prompt, response_json_schema: CLASSIFY_SCHEMA });
}
