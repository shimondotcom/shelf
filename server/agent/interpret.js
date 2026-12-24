// Reads a free-form reply to the "not sure about these" list: typed in any language,
// or transcribed from a voice note. "Yes, and the second one is Pirkei Avot by
// Steinsaltz, the Pirkei Avot is a second copy" -> structured actions.
import { invokeLLM } from '../llm.js';
import { TOPICS } from './about.js';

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
- second_copies: titles from the skipped list that they say are a second copy to add anyway
They may refer to books by position ("the second one", "the last one") or by name. Use "" for unused title and author.`;
  return llm({ prompt, response_json_schema: SCHEMA });
}

// What is a message (typed, or a transcribed voice note) asking for? Finding a book:
// "hey dewey do any of my friends have that Kahneman book about thinking"
const CLASSIFY_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: ['find_book', 'browse', 'invite', 'start_group', 'question', 'other'] },
    topic: { type: 'string', enum: [...TOPICS, ''] },
    title: { type: 'string' },
    author: { type: 'string' },
    group_name: { type: 'string' },
  },
  required: ['intent', 'topic', 'title', 'author', 'group_name'],
};

export async function classifyMessage(text, { llm = invokeLLM } = {}) {
  const prompt = `A message sent to Dewey, a librarian bot that helps friends lend each other books:
"""${text}"""

intent: "find_book" if they want to find, borrow or read a specific book (asking who has it, whether anyone has it, or saying they want it); "browse" if they want to see which books they could borrow, without naming one; "invite" if they want to add or invite friends; "start_group" if they want to set up a lending group or book club for several people; "question" if they ask about their own books or loans, or how many books Shelf has, as listed under topic; otherwise "other".
topic, for "question" only, else "":
- "my_books": how many or which books they have, own, list or offer to lend
- "my_book": one particular book of their own: whether they have it on their shelf, or who has their copy
- "lent_out": which or how many of their books other people have now, who has them, when they are due back
- "borrowed": which or how many books they are borrowing from others now, or when they must return them
- "loans": books "on loan", when it isn't clear whether they mean lent out or borrowed
- "shelf_total": how many books, or how many people sharing books, there are on Shelf altogether
Whether friends or other people have a book is "find_book", and what they could borrow is "browse", not "question". Asking to change something (add, remove, return a book) is "other".
title and author: the book they mean, as they named it (fix obvious typos; give the real title if they describe a well-known book unambiguously), or "" if not find_book or my_book.
group_name: the name they gave the new group, or "".`;
  return llm({ prompt, response_json_schema: CLASSIFY_SCHEMA });
}
