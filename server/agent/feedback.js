// "That's wrong", "not helpful": someone telling Dewey his last answer was no good. He says
// sorry and asks once what they expected. Both messages are recorded under their own kind
// ("complaint", then "expected"), so whoever improves him reads those chats first (learn.js).
// Anything they then ask for is simply done; only words he can't act on are noted.
import { say } from './lang.js';
import { NO } from './tasks.js';

// The plain ones, in English and Hebrew. The model reads the rest ("complaint" and
// "suggestion" in interpret.js).
const COMPLAINT = /^(?:(?:no|nope|dewey|sorry)[\s,.!]+)?(?:(?:that|this|it)(?:['’]?s| is| was)? (?:just |totally |completely |so )?(?:wrong|incorrect|not right|not true|not correct|not helpful|unhelpful|useless|not it|not that|not the one|not what i (?:asked|meant|wanted|said)(?: for)?)|(?:that|this|it) (?:isn|wasn)['’]?t (?:it|right|true|helpful|correct|the one|what i (?:asked|meant|wanted|said)(?: for)?)|(?:that|this) (?:didn|doesn)['’]?t help|not (?:it|that one|this one)|not helpful|unhelpful|wrong(?: answer)?|useless|bad (?:answer|bot)|you(?:['’]re| are) (?:wrong|not helpful|useless)|you (?:got (?:it|that|this) wrong|misunderstood(?: me)?|didn['’]?t understand(?: me)?)|(?:לא,? )?זה לא (?:זה|נכון|עוזר|עזר|מה ש(?:ביקשתי|התכוונתי|רציתי|שאלתי))|לא נכון|לא (?:עוזר|עזר|מועיל)|טעות|טעית|לא הבנת(?: אותי)?)[\s.!😡👎]*$|^👎[\u{1F3FB}-\u{1F3FF}]?$/iu;

// "You missed what I said": he reads their earlier message once more (conversation.js), told what
// he had taken it for, instead of making them say it again.
const MISSED = /\byou(?:['’]ve| have)? (?:(?:just |completely )?(?:missed|misunderstood|misheard|ignored)|(?:didn['’]?t|did not) (?:get|understand|read|hear|listen to)) (?:what i(?:['’]ve| just| have)? (?:said|wrote|asked|meant)|me|my (?:message|voice (?:note|message)))|\b(?:that['’]?s|that is|it['’]?s) not what i (?:said|asked|meant)|\bread (?:it|that|my message|what i (?:said|wrote)) again|לא הבנת (?:אותי|מה)|זה לא מה ש(?:אמרתי|ביקשתי|התכוונתי)|פספסת/iu;
export const missedIt = (text) => String(text || '').length <= 80 && MISSED.test(String(text || ''));
export const complains = (text) => COMPLAINT.test(String(text || '').trim());

// `before` keeps what he had asked, so a plain "149" still answers it.
export const askExpected = (user, state) => ({
  kind: 'complaint', state: { ...state, feedback: true }, replies: [say(user.lang, 'Sorry about that! What were you hoping for?')],
});

// "Good, but I'm not asking about that": he brought up the book they're reading, and they came
// for something else. Nothing went wrong, so he doesn't apologise. With more in the message
// ("...who has Emma?") the model reads it.
const SUBJECT = /(?:\bnot what i(?:['’]?m| am| was) (?:asking|talking|writing|here|texting)(?: you)? (?:about|for)|\b(?:not|didn['’]?t|wasn['’]?t) (?:ask(?:ing)?|talk(?:ing)?|writ(?:e|ing)|here|texting) (?:you )?(?:about|for) (?:that|it|this)|\b(?:about|ask(?: you)?) something else|לא (?:שאלתי |שואלת? |מדברת? )?על זה|(?:על )?משהו אחר)(?: now| right now| עכשיו)?[\s.!]*$/iu;
const WENT_WELL = /^(?:it['’]?s |all |pretty |very )*(?:good|great|fine|well|nice|amazing|טוב|מצוין|מעולה|אחלה|סבבה)(?![\p{L}])/iu;
export const changesSubject = (text) => String(text || '').length <= 80 && !/[?؟？]/.test(text) && SUBJECT.test(String(text || '').trim());
export const newSubject = (user, state, text = '') => ({
  kind: 'new_subject', state, replies: [say(user.lang, WENT_WELL.test(text.trim()) ? 'Glad to hear it! What can I help you with?' : 'No problem! What can I help you with?')],
});

// They didn't like the books he suggested, and he can't tell what they'd like instead.
export const askTaste = (user, state) => ({
  kind: 'complaint', state, replies: [say(user.lang, 'Sorry, those missed the mark. What do you like? A subject, a mood, or a book you loved will do.')],
});

export const noteExpected = (user, state, text = '') => ({
  kind: 'expected', state, replies: [NO.test(text) ? '👍' : say(user.lang, "Thanks for telling me. I've noted it, so I can do better.")],
});
