// "That's wrong", "not helpful": someone telling Dewey his last answer was no good. He says
// sorry and asks once what they expected. Both messages are recorded under their own kind
// ("complaint", then "expected"), so whoever improves him reads those chats first (learn.js).
// Anything they then ask for is simply done; only words he can't act on are noted.
import { say } from './lang.js';
import { NO } from './tasks.js';

// The plain ones, in English and Hebrew. The model reads the rest ("complaint" and
// "suggestion" in interpret.js).
const COMPLAINT = /^(?:(?:no|nope|dewey|sorry)[\s,.!]+)?(?:(?:that|this|it)(?:['’]?s| is| was)? (?:just |totally |completely |so )?(?:wrong|incorrect|not right|not true|not correct|not helpful|unhelpful|useless|not it|not that|not the one|not what i (?:asked|meant|wanted|said)(?: for)?)|(?:that|this|it) (?:isn|wasn)['’]?t (?:it|right|true|helpful|correct|the one|what i (?:asked|meant|wanted|said)(?: for)?)|(?:that|this) (?:didn|doesn)['’]?t help|not (?:it|that one|this one)|not helpful|unhelpful|wrong(?: answer)?|useless|bad (?:answer|bot)|you(?:['’]re| are) (?:wrong|not helpful|useless)|you (?:got (?:it|that|this) wrong|misunderstood(?: me)?|didn['’]?t understand(?: me)?)|(?:לא,? )?זה לא (?:זה|נכון|עוזר|עזר|מה ש(?:ביקשתי|התכוונתי|רציתי|שאלתי))|לא נכון|לא (?:עוזר|עזר|מועיל)|טעות|טעית|לא הבנת(?: אותי)?)[\s.!😡👎]*$|^👎[\u{1F3FB}-\u{1F3FF}]?$/iu;

export const complains = (text) => COMPLAINT.test(String(text || '').trim());

// `before` keeps what he had asked, so a plain "149" still answers it.
export const askExpected = (user, state) => ({
  kind: 'complaint', state: { ...state, feedback: true }, replies: [say(user.lang, 'Sorry about that. What did you expect me to do?')],
});

// They didn't like the books he suggested, and he can't tell what they'd like instead.
export const askTaste = (user, state) => ({
  kind: 'complaint', state, replies: [say(user.lang, 'Sorry, those missed the mark. What do you like? A subject, a mood, or a book you loved will do.')],
});

export const noteExpected = (user, state, text = '') => ({
  kind: 'expected', state, replies: [NO.test(text) ? '👍' : say(user.lang, "Thanks for telling me. I've noted it, so I can do better.")],
});
