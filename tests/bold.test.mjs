// Dewey's questions go out in bold (server/agent/bold.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boldQuestions, boldReplies } from '../server/agent/bold.js';

test('a question is bold, the rest around it is not', () => {
  for (const [plain, bold] of [
    ['Hi, I\'m Dewey.\n\nWhat neighborhood or town are you in? Just the area.', 'Hi, I\'m Dewey.\n\n*What neighborhood or town are you in?* Just the area.'],
    ['📚 Sam has Dune. Want me to ask to borrow it?', '📚 Sam has Dune. *Want me to ask to borrow it?*'],
    ['🤓 What book are you reading?', '🤓 *What book are you reading?*'],
    ['✓ Anotado. ¿En qué barrio estás? Solo la zona.', '✓ Anotado. *¿En qué barrio estás?* Solo la zona.'],
    ['هل أضع رفك على الخريطة؟ أجب بنعم أو لا.', '*هل أضع رفك على الخريطة؟* أجب بنعم أو لا.'],
    ['好的。你在哪个街区？只要区域。', '好的。 *你在哪个街区？* 只要区域。'],
  ]) assert.equal(boldQuestions(plain), bold);
});

test('titles, lists, links and messages to forward stay as they are', () => {
  for (const t of ['✓ Added Who Moved My Cheese?', '1. Who Moved My Cheese? by Spencer Johnson', '• Are You My Mother?', '(Heard: "who has Dune?")', 'Is it https://shelf.is/s/x?', 'Want to join? https://shelf.is/join/ABC', 'All done.']) assert.equal(boldQuestions(t), t);
  const buttons = { text: 'Ready?', template: { kind: 'x' } };
  assert.deepEqual(boldReplies(['Ready?', { text: 'Ready?', image: 'x' }, buttons]), ['*Ready?*', { text: '*Ready?*', image: 'x' }, buttons]);
});
