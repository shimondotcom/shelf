// "Can you send me a weekly summary?", "you should do audiobooks": something Dewey can't do,
// or an idea for him or Shelf. He says so honestly, passes it on, and names the closest thing
// he can do. He never says it will be built.
//
// It's recorded as a `suggestion` (learn.js): their words without anyone's name, and the idea
// in a few plain English words. The same idea keeps the same words, whoever sends it and in
// any language, so the Monday report can count how many people want it.
import { invokeLLM } from '../llm.js';
import { LANGUAGE, facts } from './explain.js';
import { say } from './lang.js';

const text = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ['cannot', 'can', 'idea', 'neither'] },
    reply: text, idea: text, names: { type: 'array', items: text },
  },
  required: ['type', 'reply', 'idea', 'names'],
};

export async function readIdea(message, lang, known = [], { llm = invokeLLM } = {}) {
  return llm({
    prompt: `You help Dewey, the friendly librarian of Shelf, on WhatsApp. Someone sent him a message he has no ready answer to. It may ask for something he can't do, or suggest an idea.

These facts are all that Dewey and Shelf can do:
${facts()}

The message:
"""${message}"""

type:
- "cannot": they ask for something the facts don't say he can do
- "can": the facts clearly say he can do exactly what they ask
- "idea": they suggest how Dewey or Shelf could be better, such as how he writes, without asking for something now
- "neither": a question or remark that isn't about what Dewey or Shelf does or could do
reply: in ${LANGUAGE[lang] || LANGUAGE.en}, one short plain sentence, as Dewey himself ("I", never "Dewey" or "he"), no greeting or markdown. For "cannot", the closest thing the facts say he can do and what to text for it, or "" if nothing is close. For "can", how to do it. Otherwise "". Never add a feature that isn't in the facts, and never say or hint that something will be built. Don't say that he can't do it or that he passes it on: that is said already.
idea: for "cannot" and "idea", what they want in 3 to 8 plain English words, such as "Weekly summary of pages read". No names of people, places or books, no contact details. Otherwise "".${known.length ? `
If it is the same idea as one of these from before, copy that one exactly:
${known.map((k) => `- ${k}`).join('\n')}` : ''}
names: every person's name in the message, exactly as written there.`,
    response_json_schema: SCHEMA,
  });
}

const withoutNames = (words, names = []) => names.map((n) => String(n).trim()).filter((n) => n.length > 1)
  .sort((a, b) => b.length - a.length).reduce((t, n) => t.replaceAll(n, '[name]'), words);

// Null when it's neither a request nor an idea. `sure`: the message was already read as one,
// so it's noted even if the model fails here.
export async function handleIdea(user, words, deps, state, sure = true) {
  const { lang } = user;
  const known = deps.ideas ? await deps.ideas().catch(() => []) : [];
  const r = await deps.readIdea(words, lang, known).catch((e) => { console.error('agent readIdea', e.message); return null; });
  const reply = String(r?.reply || '').trim().slice(0, 400);
  if (r?.type === 'can' && reply) return { kind: 'explain', state, replies: [reply] };
  if (!sure && !['cannot', 'idea'].includes(r?.type)) return null;
  const noted = { kind: 'suggestion', state, idea: String(r?.idea || '').trim().slice(0, 100), words: withoutNames(words, r?.names) };
  if (r?.type !== 'cannot') return { ...noted, replies: [say(lang, "Thanks for the idea! I'm passing it on.")] };
  return { ...noted, replies: [[say(lang, "I can't do that yet, but I'm passing your idea on."), reply].filter(Boolean).join(' ')] };
}
