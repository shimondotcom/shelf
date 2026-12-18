// node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseConfirmation } from '../server/agent/parse.js';
import { handleMessage, titlesAgree } from '../server/agent/conversation.js';
import { validSignature, parseInbound } from '../server/agent/channels/twilio.js';
import { createHmac } from 'node:crypto';

test('parses confirmation replies', () => {
  const p = (t, n = 3) => parseConfirmation(t, n);
  assert.deepEqual(p('Yes').actions, [{ kind: 'accept_rest' }]);
  assert.deepEqual(p('nope').actions, [{ kind: 'reject_rest' }]);
  assert.deepEqual(p('skip 2').actions, [{ kind: 'reject', n: 2 }]);
  assert.deepEqual(p('no 1 and 3').actions, [{ kind: 'reject', n: 1 }, { kind: 'reject', n: 3 }]);
  assert.deepEqual(p('yes, skip 2').actions, [{ kind: 'accept_rest' }, { kind: 'reject', n: 2 }]);
  assert.deepEqual(p('add 1, 3').actions, [{ kind: 'accept', n: 1 }, { kind: 'accept', n: 3 }]);
  assert.deepEqual(p('2 The Overstory').actions, [{ kind: 'correct', n: 2, text: 'The Overstory' }]);
  assert.deepEqual(p('3: Piranesi').actions, [{ kind: 'correct', n: 3, text: 'Piranesi' }]);
  assert.deepEqual(p('skip 9').understood, false); // out of range
  assert.equal(p('what is this?').understood, false);
});

test('title agreement', () => {
  assert.ok(titlesAgree('Piranesi', 'Piranesi'));
  assert.ok(titlesAgree('Sapiens', 'Sapiens: A Brief History of Humankind'));
  assert.ok(titlesAgree('The Overstory', 'Overstory'));
  assert.ok(!titlesAgree('Piranesi', 'Jonathan Strange & Mr Norrell'));
});

function fakeDeps(vision) {
  const shelf = [];
  let state = {};
  const catalog = {
    piranesi: { title: 'Piranesi', author: 'Susanna Clarke' },
    'a man called ove': { title: 'A Man Called Ove', author: 'Fredrik Backman' },
    'the overstory': { title: 'The Overstory', author: 'Richard Powers' },
    'sapiens': { title: 'Sapiens: A Brief History of Humankind', author: 'Yuval Noah Harari' },
  };
  return {
    shelf,
    deps: {
      identify: async () => vision,
      lookup: async (qs) => qs.map((q) => {
        const hit = catalog[q.title.toLowerCase()];
        return hit ? { found: true, ...hit, isbn13: '978' } : { found: false };
      }),
      addBooks: async (_u, books) => { shelf.push(...books); return { added: books, failed: [] }; },
      loadState: async () => state,
      saveState: async (_u, s) => { state = s; },
      shelfUrl: () => 'https://shelf.is/shelf/dana',
    },
  };
}

test('photo: adds sure books, asks about the rest, then applies the reply', async () => {
  const { deps, shelf } = fakeDeps({
    books: [
      { title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' },
      { title: 'Sapiens', author: 'Harari', visible_text: 'SAPIENS', confidence: 'high' },
      { title: 'A Man Called Ove', author: '', visible_text: 'A MAN CALL', confidence: 'medium' },
      { title: 'The Overs', author: '', visible_text: 'THE OVERS', confidence: 'low' },
    ],
    unreadable_count: 2,
  });
  const user = { id: 'u1', email: 'dana@example.com' };

  const first = await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  const reply = first.replies[0];
  assert.match(reply, /Added 2 books to your shelf: Piranesi, Sapiens/);
  assert.match(reply, /1\. A Man Called Ove by Fredrik Backman\?/);
  assert.match(reply, /2\. "THE OVERS" \(no match found\)/);
  assert.match(reply, /2 books I couldn't read/);
  assert.equal(shelf.length, 2);

  const second = await handleMessage({ user, text: 'yes, 2 The Overstory' }, deps);
  assert.match(second.replies[0], /Added A Man Called Ove, The Overstory\./);
  assert.match(second.replies[0], /That's everything/);
  assert.deepEqual(shelf.map((b) => b.title), ['Piranesi', 'Sapiens: A Brief History of Humankind', 'A Man Called Ove', 'The Overstory']);
});

test('unclear reply re-asks without losing the list', async () => {
  const { deps } = fakeDeps({ books: [{ title: 'A Man Called Ove', author: '', visible_text: 'OVE', confidence: 'medium' }], unreadable_count: 0 });
  const user = { id: 'u1', email: 'd@example.com' };
  await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  const r = await handleMessage({ user, text: 'hmm which one' }, deps);
  assert.match(r.replies[0], /didn't follow/);
  const r2 = await handleMessage({ user, text: 'n' }, deps);
  assert.match(r2.replies[0], /Skipped that one/);
});

test('no photo and nothing pending gets the help text', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  const r = await handleMessage({ user: { id: 'u' }, text: 'hi' }, deps);
  assert.match(r.replies[0], /photo of your books/);
});

test('twilio signature and inbound parsing', () => {
  const url = 'https://shelf.is/api/agent/twilio';
  const params = { From: 'whatsapp:+15551234567', To: 'whatsapp:+15550000000', Body: 'hi', NumMedia: '1', MediaUrl0: 'https://api.twilio.com/m/1', MediaContentType0: 'image/jpeg' };
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const sig = createHmac('sha1', 'secret').update(data).digest('base64');
  assert.ok(validSignature(url, params, sig, 'secret'));
  assert.ok(!validSignature(url, { ...params, Body: 'tampered' }, sig, 'secret'));
  assert.deepEqual(parseInbound(params).media, [{ url: 'https://api.twilio.com/m/1', mediaType: 'image/jpeg' }]);
});

test('bare numbers continue the previous command', () => {
  assert.deepEqual(parseConfirmation('skip 1, 3', 3).actions, [{ kind: 'reject', n: 1 }, { kind: 'reject', n: 3 }]);
});

test('new WhatsApp user gets a welcome; "link" sends a sign-in link', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  deps.signInLink = async () => 'https://shelf.is/auth/link?token_hash=abc';
  const user = { id: 'u', full_name: 'Dana Levi' };
  const hi = await handleMessage({ user, text: 'hi', isNew: true }, deps);
  assert.match(hi.replies[0], /^Hi Dana, welcome to Shelf/);
  const link = await handleMessage({ user, text: 'Link' }, deps);
  assert.match(link.replies[0], /auth\/link\?token_hash=abc/);
});

test('books already on the shelf are not re-added unless confirmed as a second copy', async () => {
  const { deps, shelf } = fakeDeps({
    books: [
      { title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' },
      { title: 'The Overstory', author: 'Richard Powers', visible_text: 'THE OVERSTORY', confidence: 'high' },
      { title: 'A Man Called Ove', author: '', visible_text: 'OVE', confidence: 'medium' },
    ],
    unreadable_count: 0,
  });
  deps.existingBooks = async () => [{ title: 'Piranesi', author: 'Susanna Clarke', isbn: '' }];
  const user = { id: 'u1', email: 'd@example.com' };
  const r = await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /Added 1 book to your shelf: The Overstory/);
  assert.match(r.replies[0], /1\. A Man Called Ove by Fredrik Backman\?/);
  assert.match(r.replies[0], /2\. Piranesi is already on your shelf\. Reply "add 2" if this is a second copy\./);
  assert.match(r.replies[0], /Reply Y to add the new ones/);
  // "yes" adds the new guess but not the duplicate
  await handleMessage({ user, text: 'yes' }, deps);
  assert.deepEqual(shelf.map((b) => b.title), ['The Overstory', 'A Man Called Ove']);
});

test('a duplicate can be added as a second copy', async () => {
  const { deps, shelf } = fakeDeps({ books: [{ title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' }], unreadable_count: 0 });
  deps.existingBooks = async () => [{ title: 'Piranesi: A Novel', author: 'Clarke', isbn: '' }];
  const user = { id: 'u1', email: 'd@example.com' };
  const r = await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /Already on your shelf, so I left these out/);
  assert.equal(shelf.length, 0);
  await handleMessage({ user, text: 'add 1' }, deps);
  assert.deepEqual(shelf.map((b) => b.title), ['Piranesi']);
});
