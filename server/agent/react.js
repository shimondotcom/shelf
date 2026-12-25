// A reply that is only an emoji, which WhatsApp shows large. Twilio can't put a reaction
// on someone's message, so this is the closest thing. Used in place of words, never on
// top of them.
const LOVE = /\b(?:love|loving|amazing|awesome|fantastic|brilliant|wonderful|perfect|incredible|wow)\b|אוהב|מדהים|מושלם|מעולה|איזה יופי|וואו|genial|increíble|me encanta|j'adore|génial|super\b|toll\b|liebe|wunderbar|adorei|incrível|amei|رائع|مذهل|शानदार|कमाल|太棒|喜欢|[😍🥰🤩]/iu;
const THANKS = /^(?:(?:many |ok(?:ay)?,? |great,? )?(?:thanks|thank you|thx|ty)(?: (?:so much|a lot|dewey|very much))*|תודה(?: רבה)?(?: דיואי)?)$/i;
const HEARTS = /^[❤♥💕💖💗💙💚💛🧡💜🖤🤍🤎💞💓💘🙏😘🤗]+$/u;
const BOOKS = /^[📚📖📕📗📘📙🤓]+$/u;
const PRAISE = /^(?:(?:i |we )?(?:love|loved) (?:it|this|you|that)|(?:that's |this is |you're |so )?(?:amazing|awesome|fantastic|brilliant|wonderful|perfect|incredible)|wow|מדהים|מושלם|מעולה|איזה יופי|וואו|[😍🥰🤩]+)$/iu;
const FINE = /^(?:ok|okay|okey|cool|great|nice|got it|sounds good|good|no thanks|no thank you|never ?mind|אוקיי|אוקי|סבבה|לא תודה|אין צורך|[👍👌🙌]+)$/iu;

// The emoji that answers this message, or null when it needs words.
export function reaction(text) {
  const t = String(text || '').replace(/\uFE0F|\u200D|[\u{1F3FB}-\u{1F3FF}]/gu, '').replace(/[\s.!,]+$/, '').trim();
  if (!t) return null;
  if (THANKS.test(t) || HEARTS.test(t)) return '❤️';
  if (BOOKS.test(t)) return '📚';
  if (PRAISE.test(t)) return '😍';
  return FINE.test(t) ? '👍' : null;
}

// For a longer friendly message, which the model recognised as one.
export const thanksReaction = (text) => (LOVE.test(String(text || '')) ? '😍' : '❤️');
