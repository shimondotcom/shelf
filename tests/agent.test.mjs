// node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseConfirmation } from '../server/agent/parse.js';
import { handleMessage, isOnShelf, pickMatch, titlesAgree } from '../server/agent/conversation.js';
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
  assert.match(reply, /✓ Added 2 books: Piranesi, Sapiens\./);
  assert.match(reply, /looks like A Man Called Ove by Fredrik Backman\. Should I add it to your shelf\?\nReply yes to add it/);
  assert.match(reply, /Couldn't identify 3 books/);
  assert.doesNotMatch(reply, /OVERS/);
  assert.equal(shelf.length, 2);

  const second = await handleMessage({ user, text: 'yes' }, deps);
  assert.match(second.replies[0], /✓ Added A Man Called Ove\./);
  assert.doesNotMatch(second.replies[0], /http/); // WhatsApp makes a card of any link
  assert.deepEqual(shelf.map((b) => b.title), ['Piranesi', 'Sapiens: A Brief History of Humankind', 'A Man Called Ove']);
});

test('a clearly read book the catalogue lacks is added with a cropped cover and flagged', async () => {
  const { deps, shelf } = fakeDeps({ books: [{ title: 'State Makers', author: '', visible_text: 'STATE MAKERS', confidence: 'high', box: [0.5, 0.3, 0.8, 0.6] }], unreadable_count: 0 });
  deps.coverFor = async () => 'https://img/crop.jpg';
  const r = await handleMessage({ user: { id: 'u', email: 'd@x' }, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /✓ Added State Makers from the photo/);
  assert.deepEqual(shelf, [{ title: 'State Makers', author: '', cover_image: 'https://img/crop.jpg', needs_isbn: true }]);
});

test('a title search that returns a different book counts as no match', async () => {
  const { deps, shelf } = fakeDeps({ books: [{ title: 'History Makers', author: '', visible_text: 'HISTORY', confidence: 'medium' }], unreadable_count: 0 });
  deps.lookup = async () => [{ found: true, title: 'Spanish in 60 Days', author: 'Not Stated' }];
  const r = await handleMessage({ user: { id: 'u', email: 'd@x' }, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /Couldn't identify 1 book\./);
  assert.doesNotMatch(r.replies[0], /Spanish/);
  assert.equal(shelf.length, 0);
});

test('an ISBN read from the back is looked up exactly and added without asking', async () => {
  const { deps, shelf } = fakeDeps({ books: [{ title: 'ISBN 9781571896995', author: '', isbn: '9781571896995', visible_text: '', confidence: 'medium' }], unreadable_count: 0 });
  deps.lookupIsbn = async (isbns) => isbns.map(() => ({ found: true, title: 'The Power of Kabbalah', author: 'Yehuda Berg', isbn13: '9781571896995' }));
  deps.lookup = async () => { throw new Error('should not search by title'); };
  const r = await handleMessage({ user: { id: 'u', email: 'd@x' }, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /✓ Added The Power of Kabbalah/);
  assert.equal(shelf[0].isbn13, '9781571896995');
});

test('the same book twice in a photo is added once; catalogue text is tidied', async () => {
  const { deps, shelf } = fakeDeps({
    books: [
      { title: 'The Laws of Lashon Hara', author: '', visible_text: 'LAWS', confidence: 'high' },
      { title: 'The Laws of Lashon Hara', author: '', visible_text: 'LAWS', confidence: 'high' },
    ],
    unreadable_count: 0,
  });
  deps.lookup = async (qs) => qs.map(() => ({ found: true, title: 'The Laws of Lashon Hara &amp; Rechilus', author: 'Not Stated' }));
  const r = await handleMessage({ user: { id: 'u', email: 'd@x' }, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /✓ Added The Laws of Lashon Hara & Rechilus\./);
  assert.equal(shelf.length, 1);
  assert.equal(shelf[0].author, '');
});

test('free-form replies and voice notes are understood', async () => {
  const { deps, shelf } = fakeDeps({ books: [{ title: 'Pirkei', author: '', visible_text: 'PIRKEI', confidence: 'medium' }], unreadable_count: 0 });
  deps.interpret = async (text, pending) => {
    assert.equal(text, 'the first one is Pirkei Avot by Steinsaltz');
    assert.equal(pending.length, 1);
    return { items: [{ n: 1, action: 'rename', title: 'Pirkei Avot', author: 'Steinsaltz' }], rest: 'leave', second_copies: [] };
  };
  deps.transcribe = async () => 'the first one is Pirkei Avot by Steinsaltz';
  deps.lookup = async (qs) => qs.map((q) => (q.title === 'Pirkei Avot'
    ? { found: true, title: 'Pirkei Avot: With Commentary', author: 'Adin Even-Israel Steinsaltz' }
    : { found: true, title: 'Pirkei Avot Illustrated', author: 'Someone Else' }));
  const user = { id: 'u', email: 'd@x' };
  await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  const r = await handleMessage({ user, audio: { data: 'AAAA', mediaType: 'audio/ogg' } }, deps);
  assert.match(r.replies[0], /^\(Heard: "the first one is Pirkei Avot by Steinsaltz"\)/);
  assert.match(r.replies[0], /✓ Added Pirkei Avot\./);
  assert.equal(shelf.length, 1);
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
  const r = await handleMessage({ user: { id: 'u' }, text: 'what can you do' }, deps);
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

test('a message to the old number only hears where Dewey is now', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'x' });
  await import('../server/client.js'); // Deno.env
  const { movedReply } = await import('../server/agent/moved.js');
  const old = 'whatsapp:+16206478408';
  assert.match(movedReply({ to: old, text: 'who has Dune?' }), /^I've moved to a new number 📚 .*https:\/\/wa\.me\/12165009420\?text=who%20has%20Dune%3F$/);
  assert.match(movedReply({ to: old, text: 'היי דיואי' }), /^עברתי למספר חדש/);
  assert.match(movedReply({ to: old, text: 'Approve', payload: 'lend:approve:r1' }), /text=Hi%20Dewey$/);
  assert.match(movedReply({ to: old }), /text=Hi%20Dewey$/); // a photo
  assert.equal(movedReply({ to: 'whatsapp:+12165009420', text: 'hi' }), null);
  // Through the webhook, unsigned; the current number still needs a signature.
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'secret' });
  try {
    const { POST } = await import('../api/agent/twilio.js');
    const post = (To) => POST(new Request('https://shelf.is/api/agent/twilio', { method: 'POST', body: new URLSearchParams({ From: 'whatsapp:+15551234567', To, Body: 'hi' }) }));
    const answer = await post(old);
    assert.equal(answer.status, 200);
    assert.match(await answer.text(), /<Message>I.*ve moved/);
    assert.equal((await post('whatsapp:+12165009420')).status, 403);
  } finally { delete process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_AUTH_TOKEN; }
});

test('commands picked from WhatsApp\'s list work, in the language of the chat', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  deps.signInLink = async () => 'https://shelf.is/auth/link?token_hash=abc';
  const user = { id: 'u', full_name: 'Dana Levi' };
  const ask = async (text) => (await handleMessage({ user, text }, deps)).replies[0];
  assert.match(await ask('/link'), /token_hash=abc/);
  for (const c of ['help', 'lend']) assert.deepEqual(await ask(`/${c}`), await ask(c));
  await ask('היי דיואי');
  assert.match(await ask('/help'), /^היי, אני דיואי/);
  const { readCommand } = await import('../server/agent/invite.js');
  assert.equal(readCommand('books', {}).type, 'books');
  assert.equal(readCommand('invite', {}).type, 'invite');
  const { alertCommand } = await import('../server/agent/alerts.js');
  assert.equal(alertCommand('/stop'), 'stop');
});

test('bare numbers continue the previous command', () => {
  assert.deepEqual(parseConfirmation('skip 1, 3', 3).actions, [{ kind: 'reject', n: 1 }, { kind: 'reject', n: 3 }]);
});

test('new WhatsApp user gets a welcome; "link" sends a sign-in link', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  deps.signInLink = async () => 'https://shelf.is/auth/link?token_hash=abc';
  const user = { id: 'u', full_name: 'Dana Levi' };
  const hi = await handleMessage({ user, text: 'hi', isNew: true }, deps);
  assert.match(hi.replies[0], /^Hi, I.m Dewey 🤓, Shelf.s librarian\. [^]*\n\nWhat book are you reading\? Text me the title or a photo\.$/);
  const link = await handleMessage({ user, text: 'Link' }, deps);
  assert.match(link.replies[0], /auth\/link\?token_hash=abc/);
});

test('books already on the shelf are summarized, not re-added, and can be added as a second copy', async () => {
  const { deps, shelf } = fakeDeps({
    books: [
      { title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' },
      { title: 'The Overstory', author: 'Richard Powers', visible_text: 'THE OVERSTORY', confidence: 'high' },
      { title: 'A Man Called Ove', author: '', visible_text: 'OVE', confidence: 'medium' },
    ],
    unreadable_count: 0,
  });
  deps.existingBooks = async () => [{ title: 'Piranesi: A Novel', author: 'Clarke', isbn: '' }];
  const user = { id: 'u1', email: 'd@example.com' };
  const r = await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /✓ Added The Overstory/);
  assert.match(r.replies[0], /Skipped 1 already on your shelf/);
  assert.match(r.replies[0], /looks like A Man Called Ove by Fredrik Backman\./);
  await handleMessage({ user, text: 'yes' }, deps);
  assert.deepEqual(shelf.map((b) => b.title), ['The Overstory', 'A Man Called Ove']);

  deps.interpret = async () => ({ items: [], rest: 'leave', second_copies: ['Piranesi'] });
  const c = await handleMessage({ user, text: 'actually piranesi is a second copy' }, deps);
  assert.match(c.replies[0], /✓ Added Piranesi\./);
  assert.deepEqual(shelf.map((b) => b.title), ['The Overstory', 'A Man Called Ove', 'Piranesi']);
});

test('one book is one short message, with how to show it to friends the first time', async () => {
  const { deps } = fakeDeps({ books: [{ title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' }], unreadable_count: 0 });
  let books = Array.from({ length: 20 }, (_, i) => ({ id: `b${i}`, title: `Book ${i}` }));
  deps.existingBooks = async () => books;
  deps.friendInvite = async () => ({ message: 'https://shelf.is/join/ABCDEFGH' });
  deps.people = async () => ({ friends: ['Sam'], groups: [] });
  const send = async (id) => (await handleMessage({ user: { id }, images: [{ url: 'x' }] }, deps)).replies;
  assert.deepEqual(await send('u1'), ['✓ Added Piranesi. Stamped and shelved! 📇 📚 You have 21 books on your shelf.\n\nWant your friends to see your books? Reply "invite" and I\'ll write a message you can forward.']);
  assert.deepEqual(await send('u1'), ['✓ Added Piranesi. Stamped and shelved! 📇 📚 You have 21 books on your shelf.']);
  books = [{ id: 'b', title: 'Piranesi', author: 'Susanna Clarke' }];
  assert.deepEqual(await send('u3'), ['Piranesi is already on your shelf.']);
});

test('a new photo starts a fresh list instead of piling onto old guesses', async () => {
  const { deps } = fakeDeps({ books: [{ title: 'A Man Called Ove', author: '', visible_text: 'OVE', confidence: 'medium' }], unreadable_count: 0 });
  const user = { id: 'u', email: 'd@x' };
  await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  const r = await handleMessage({ user, images: [{ url: 'y' }] }, deps);
  assert.doesNotMatch(r.replies[0], /2\./);
});

test('unsure and unknown books are described by look and place, with a picture', async () => {
  const { deps } = fakeDeps({
    books: [
      { title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high', looks: 'white paperback', box: [0.05, 0.05, 0.3, 0.3] },
      { title: 'A Man Called Ove', author: '', visible_text: 'A MAN CALL', confidence: 'medium', looks: 'a blue hardcover', box: [0.05, 0.05, 0.3, 0.3] },
      { title: 'The Overs', author: '', visible_text: 'THE OVERS', confidence: 'low', looks: 'red paperback', box: [0.7, 0.7, 0.95, 0.95] },
    ],
    unreadable_count: 0,
  });
  deps.cropCover = async () => 'https://img/ove.jpg';
  const r = await handleMessage({ user: { id: 'u1', email: 'd@example.com' }, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /Couldn't identify the red paperback at bottom right\./);
  const q = r.replies[1];
  assert.equal(q.image, 'https://img/ove.jpg');
  assert.match(q.text, /^The blue hardcover at top left looks like A Man Called Ove by Fredrik Backman\. Should I add it to your shelf\?/);
});

test('the photo comes back marked: numbers for guesses, * for unknown books', async () => {
  const { deps } = fakeDeps({
    books: [
      { title: 'A Man Called Ove', author: '', visible_text: 'A MAN CALL', confidence: 'medium', looks: 'blue hardcover', box: [0.05, 0.05, 0.3, 0.3] },
      { title: 'The Overs', author: '', visible_text: 'THE OVERS', confidence: 'low', looks: 'red paperback', box: [0.7, 0.7, 0.95, 0.95] },
    ],
    unreadable_count: 0,
  });
  let marks;
  deps.markPhoto = async (_img, m) => { marks = m; return 'https://img/marked.jpg'; };
  const r = await handleMessage({ user: { id: 'u1', email: 'd@example.com' }, images: [{ url: 'x' }] }, deps);
  assert.deepEqual(marks.map((m) => m.label), ['1', '*']);
  assert.equal(r.replies[0].image, 'https://img/marked.jpg');
  assert.match(r.replies[0].text, /Couldn't identify the book marked \* in the photo\./);
  assert.match(r.replies[0].text, /Book 1 in the photo \(the blue hardcover at top left\) looks like A Man Called Ove/);
});

test('an unidentified entry on top of an identified book is not counted twice', async () => {
  const { deps } = fakeDeps({
    books: [
      { title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high', box: [0.2, 0.3, 0.5, 0.6] },
      { title: 'Open my eyes that I may gaze', author: '', visible_text: 'Open my eyes', confidence: 'low', box: [0.22, 0.32, 0.48, 0.5] },
    ],
    unreadable_count: 0,
  });
  deps.existingBooks = async () => [{ title: 'Piranesi', author: 'Clarke', isbn: '' }];
  const r = await handleMessage({ user: { id: 'u1', email: 'd@example.com' }, images: [{ url: 'x' }] }, deps);
  assert.match(r.replies[0], /Skipped 1 already on your shelf/);
  assert.doesNotMatch(r.replies[0], /Couldn't identify/);
});

test('a barcode just outside the model\'s rough box still goes to that book', async () => {
  const { identifyBooks } = await import('../server/agent/vision.js');
  const sharp = (await import('sharp')).default;
  const data = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const llm = async ({ prompt }) => (/close-up/.test(prompt) ? { books: [] } : {
    books: [{ title: 'The Inner Dimension', author: '', isbn: '', visible_text: 'Open my eyes', looks: 'brown hardcover', confidence: 'medium', box: [0.2, 0.3, 0.5, 0.55] }],
    unreadable_count: 0,
  });
  const barcodes = async () => [{ isbn: '9789655320589', box: [0.4, 0.58, 0.5, 0.62] }];
  const r = await identifyBooks({ data, mediaType: 'image/jpeg' }, { llm, barcodes });
  assert.equal(r.books.length, 1);
  assert.equal(r.books[0].isbn, '9789655320589');
});

test('one book, whose printed ISBN was read differently: its barcode wins', async () => {
  const { identifyBooks } = await import('../server/agent/vision.js');
  const sharp = (await import('sharp')).default;
  const data = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const llm = async () => ({ books: [{ title: '', author: '', isbn: '9780306406157', visible_text: '', looks: '', confidence: 'medium', box: [0, 0, 1, 1] }], unreadable_count: 0 });
  const r = await identifyBooks({ data, mediaType: 'image/jpeg' }, { llm, barcodes: async () => [{ isbn: '9789655320589', box: [0.4, 0.4, 0.6, 0.6] }] });
  assert.deepEqual(r.books.map((b) => b.isbn), ['9789655320589']);
});

test('a big box spilling over a neighbour does not take the neighbour\'s barcode', async () => {
  const { identifyBooks } = await import('../server/agent/vision.js');
  const sharp = (await import('sharp')).default;
  const data = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const llm = async ({ prompt }) => (/close-up/.test(prompt) ? { books: [] } : {
    books: [
      { title: 'Jewish Wisdom in the Numbers', author: '', isbn: '', visible_text: '', looks: '', confidence: 'high', box: [0.3, 0.02, 0.55, 0.62] },
      { title: 'The Inner Dimension', author: '', isbn: '', visible_text: '', looks: '', confidence: 'medium', box: [0.1, 0.4, 0.48, 0.57] },
    ],
    unreadable_count: 0,
  });
  const barcodes = async () => [
    { isbn: '9789655320589', box: [0.41, 0.6, 0.45, 0.6] },
    { isbn: '9781422613443', box: [0.26, 0.25, 0.3, 0.25] },
  ];
  const r = await identifyBooks({ data, mediaType: 'image/jpeg' }, { llm, barcodes });
  assert.deepEqual(r.books.map((b) => [b.title, b.isbn]), [
    ['Jewish Wisdom in the Numbers', '9781422613443'],
    ['The Inner Dimension', '9789655320589'],
  ]);
});

test('an ISBN-10 the model read and the barcode\'s ISBN-13 are the same book', async () => {
  const { identifyBooks } = await import('../server/agent/vision.js');
  const sharp = (await import('sharp')).default;
  const data = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const llm = async ({ prompt }) => (/close-up/.test(prompt) ? { books: [] } : {
    books: [{ title: '', author: '', isbn: '0940118904', visible_text: '', looks: 'yellow', confidence: 'low', box: [0.17, 0.55, 0.47, 0.89] }],
    unreadable_count: 0,
  });
  const barcodes = async () => [{ isbn: '9780940118904', box: [0.27, 0.78, 0.32, 0.78] }];
  const r = await identifyBooks({ data, mediaType: 'image/jpeg' }, { llm, barcodes });
  assert.equal(r.books.length, 1);
  assert.equal(r.books[0].isbn, '9780940118904');
});

test('a catalogue subtitle without a colon still counts as the same book on the shelf', () => {
  const shelf = [{ title: "The Garden of Peace The Real Man's Guide to Marriage", author: '', isbn: '9789659134250' }];
  assert.ok(isOnShelf({ title: 'The Garden of Peace: A Marital Guide for Men Only', author: 'Shalom Arush' }, shelf));
  assert.ok(!isOnShelf({ title: 'The Garden', author: '' }, shelf));
});

test('a title spelled a little differently, by the same author, is the book on the shelf', () => {
  const shelf = [{ title: 'Pirkei Avot', author: 'Samson Raphael Hirsch' }, { title: 'Jewish Holidays Volume 1', author: 'Ana Levi' }];
  assert.ok(isOnShelf({ title: 'The Hirsch Pirkei Avos', author: 'Rav Samson Raphael Hirsch' }, shelf));
  for (const other of [
    { title: 'Pirkei Avos', author: 'Moshe Lieber' }, { title: 'The Hirsch Chumash', author: 'Samson Raphael Hirsch' },
    { title: 'Jewish Holidays Volume 2', author: 'Ana Levi' }, { title: 'Pirkei Avot Treasury', author: 'Samson Raphael Hirsch' },
  ]) assert.ok(!isOnShelf(other, shelf), other.title);
});

test('who has a book: friends by name, asks to borrow on yes', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  const asked = [];
  deps.findBooks = async (_u, q) => ({
    mine: q.title === 'Piranesi' ? [{ book_id: 'b1', title: 'Piranesi', author: 'Susanna Clarke', owner: 'Sam', source: 'friend', status: 'available' }] : [],
    elsewhere: q.title === 'Dune' ? 2 : 0,
  });
  deps.requestBorrow = async (_u, o) => { asked.push(o.book_id); };
  const user = { id: 'u1', email: 'd@example.com' };
  const r = await handleMessage({ user, text: 'anyone have Piranesi?' }, deps);
  assert.match(r.replies[0], /Sam has Piranesi\. Want me to ask to borrow it\?/);
  const y = await handleMessage({ user, text: 'yes please' }, deps);
  assert.match(y.replies[0].text, /Asked Sam for Piranesi/);
  assert.deepEqual(asked, ['b1']);
  const d = await handleMessage({ user, text: 'who has Dune' }, deps);
  assert.match(d.replies[0], /None of your friends or groups has Dune yet\. 2 other people on Shelf have it/);
  assert.doesNotMatch(d.replies[0], /Sam/);
});

test('a voice note asking for a book is understood', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  deps.transcribe = async () => 'hey do any of my friends have that Kahneman book about fast and slow thinking';
  deps.classify = async () => ({ intent: 'find_book', title: 'Thinking, Fast and Slow', author: 'Daniel Kahneman' });
  deps.findBooks = async () => ({ mine: [{ book_id: 'b2', title: 'Thinking, Fast and Slow', owner: 'Ari', source: 'group', group_name: 'Book Club', status: 'on_loan' }], elsewhere: 0 });
  deps.watchBook = async () => {};
  const r = await handleMessage({ user: { id: 'u1', email: 'd@example.com' }, audio: { data: 'x' } }, deps);
  assert.match(r.replies[0], /Ari \(Book Club\) has Thinking, Fast and Slow, but it's lent out right now\. Want me to tell you when it's back\?/);
});

test('every Dewey message is in every language', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { REPLIES } = await import('../server/agent/lang.js');
  const files = [...readdirSync('server/agent').filter((f) => f.endsWith('.js') && f !== 'lang.js').map((f) => `server/agent/${f}`), 'api/agent/twilio.js'];
  const missing = [];
  const str = String.raw`(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")`;
  const call = new RegExp(String.raw`\bsay(N)?\(\s*[^,()]+,\s*(?:[^,()?'"]+\?\s*${str}\s*:\s*${str}|(?:[^,()'"]+,\s*)?${str}(?:\s*,\s*${str})?)`, 'g');
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(call)) {
      for (const s of m.slice(2).filter((x) => x !== undefined)) {
        const key = s.replace(/\\(['"\\])/g, '$1');
        for (const lang in REPLIES) if (REPLIES[lang][key] === undefined) missing.push(`${lang} ${f}: ${key}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('Dewey answers in the language of the message', async () => {
  const { deps } = fakeDeps({ books: [], unreadable_count: 0 });
  deps.findBooks = async (_u, q) => ({ mine: /פירנזי|Piranesi/.test(q.title) ? [{ book_id: 'b1', title: q.title, owner: 'מאיה', source: 'friend', status: 'available' }] : [], elsewhere: 0 });
  deps.requestBorrow = async () => {};
  const user = { id: 'u1', email: 'd@example.com', full_name: 'Dana Levi' };
  const hi = await handleMessage({ user, text: 'היי דיואי' }, deps);
  assert.match(hi.replies[0], /^היי, אני דיואי 🤓/);
  const f = await handleMessage({ user, text: 'למישהו יש את פירנזי?' }, deps);
  assert.equal(f.replies[0], '📚 למאיה יש את פירנזי. לבקש אותו בשבילכם?');
  const y = await handleMessage({ user, text: 'כן' }, deps);
  assert.match(y.replies[0].text, /^✓ ביקשתי ממאיה את פירנזי/);
  const en = await handleMessage({ user, text: 'anyone have Piranesi?' }, deps);
  assert.match(en.replies[0], /has Piranesi\. Want me to ask/);
  const hello = await handleMessage({ user: { ...user, locale: 'he' }, text: 'Hi Dewey' }, deps);
  assert.match(hello.replies[0], /^Hi Dana! 🤓/);
});

test('Hebrew replies to the unsure list', () => {
  const p = (t) => parseConfirmation(t, 3).actions;
  assert.deepEqual(p('כן'), [{ kind: 'accept_rest' }]);
  assert.deepEqual(p('2 לא'), [{ kind: 'reject', n: 2 }]);
  assert.deepEqual(p('1 זה פרקי אבות'), [{ kind: 'correct', n: 1, text: 'פרקי אבות' }]);
  assert.deepEqual(p('לא 1 ו-3'), [{ kind: 'reject', n: 1 }, { kind: 'reject', n: 3 }]);
});

test('"find" and "lend": find a book, lend my books, and then the other', async () => {
  const { deps } = fakeDeps({ books: [{ title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' }], unreadable_count: 0 });
  deps.findBooks = async () => ({ mine: [{ book_id: 'b1', title: 'Dune', owner: 'Sam', source: 'friend', status: 'available' }], elsewhere: 0 });
  deps.requestBorrow = async () => {};
  const user = { id: 'u1', email: 'd@example.com' };
  const find = await handleMessage({ user, text: 'Find a book', payload: 'dewey:find' }, deps);
  assert.match(find.replies[0], /Tell me a title or an author/);
  const bare = await handleMessage({ user, text: 'Dune' }, deps); // the answer to "tell me a title"
  assert.match(bare.replies[0], /Sam has Dune/);
  const yes = await handleMessage({ user, text: 'yes' }, deps);
  assert.match(yes.replies[0].text, /Asked Sam for Dune/);
  assert.equal(yes.replies.length, 1);
  assert.match(yes.replies[0].text, /\n\nWhile you wait, got any books you'd lend\? Send me one photo of a few of them\.$/);
  const lend = await handleMessage({ user, text: 'lend' }, deps);
  assert.match(lend.replies[0].text, /covers or barcodes showing/);
  assert.match(lend.replies[0].image, /\/dewey\/photo-ways\.jpg$/);
  const typedHe = await handleMessage({ user, text: 'להשאיל ספרים' }, deps);
  assert.match(typedHe.replies[0].text, /הכריכה או הברקוד/);
});

// Front covers: no ISBN to go by, so the catalogue's answer has to be the right book.
const hit = (...books) => ({ found: true, ...books[0], matches: books });

test('of books that share a title, the one by the author on the cover is picked', () => {
  const m = pickMatch({ title: 'Wildfire', author: 'Hannah Grace' }, hit(
    { title: 'Wildfire', author: 'Ilona Andrews', cover_image: 'a.jpg' },
    { title: 'Wildfire: A Novel', author: 'Grace, Hannah', cover_image: '' },
  ));
  assert.equal(m.title, 'Wildfire: A Novel');
  assert.equal(m.doubtful, false);
  assert.equal(pickMatch({ title: 'Wildfire', author: 'Hannah Grace' }, hit({ title: 'Wildfire', author: 'Ilona Andrews' })).doubtful, true);
});

test('a title with its subtitle is the book, not another one that starts with the same word', () => {
  const by = { author: 'Susan Cain', cover_image: 'a.jpg' };
  assert.match(pickMatch({ title: 'Quiet', author: 'Susan Cain' }, hit({ ...by, title: 'Quiet Journal' }, { ...by, title: "Quiet: The Power of Introverts in a World That Can't Stop Talking" })).title, /Introverts/);
});

test('another book of the same series is not taken for the one on the cover', () => {
  const guess = { title: 'Bridgerton: Romancing Mister Bridgerton', author: 'Julia Quinn' };
  const other = { title: 'Bridgerton: The Duke and I', author: 'Julia Quinn', cover_image: 'a.jpg' };
  assert.equal(pickMatch(guess, hit(other, { title: 'Romancing Mister Bridgerton', author: 'Julia Quinn' })).title, 'Romancing Mister Bridgerton');
  assert.equal(pickMatch(guess, hit(other)).doubtful, true);
  assert.equal(pickMatch({ title: 'The Ex Talk', author: '' }, hit({ title: 'Cooking for Two', author: 'X' })), null);
});

test('an author in another alphabet, or a missing subtitle, is no reason to doubt', () => {
  assert.equal(pickMatch({ title: 'Sapiens: A Brief History of Humankind', author: 'Yuval Noah Harari' }, hit({ title: 'Sapiens', author: 'יובל נח הררי' })).doubtful, false);
});

test('a photo of front covers adds the books, and asks when the catalogue has only another author', async () => {
  const book = (title, author) => ({ title, author, isbn: '', visible_text: title, side: 'front', confidence: 'high', box: null });
  const { deps } = fakeDeps({ books: [book('The Ex Talk', 'Rachel Lynn Solomon'), book('Wildfire', 'Hannah Grace')], unreadable_count: 0 });
  deps.lookup = async () => [hit({ title: 'The Ex Talk', author: 'Rachel Lynn Solomon' }), hit({ title: 'Wildfire', author: 'Ilona Andrews' })];
  const { handlePhoto } = await import('../server/agent/conversation.js');
  const r = await handlePhoto({ email: 'a@b.c', lang: 'en' }, [{}], deps, {});
  assert.equal(r.added, 1);
  assert.equal(r.state.pending.length, 1);
  assert.match(JSON.stringify(r.replies), /Added 1 book: The Ex Talk|Added The Ex Talk/);
});

test('front covers that were read are not looked at a second time', async () => {
  const { identifyBooks } = await import('../server/agent/vision.js');
  const sharp = (await import('sharp')).default;
  const data = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
  let calls = 0;
  const llm = async () => { calls += 1; return { books: [{ title: 'Wildfire', author: 'Hannah Grace', isbn: '', visible_text: 'Wildfire', side: 'front', looks: '', confidence: 'high', box: [0.1, 0.1, 0.5, 0.5] }], unreadable_count: 0 }; };
  await identifyBooks({ data, mediaType: 'image/jpeg' }, { llm, barcodes: async () => [] });
  assert.equal(calls, 1);
});

test('a printed copy in the language of the cover is picked over audiobooks, translations and sets', () => {
  const by = { author: 'Hannah Grace', cover_image: 'a.jpg' };
  const found = hit(
    { ...by, title: 'Wildfire', language: 'eng', binding: 'Audio Cassette' },
    { ...by, title: 'Wildfire', language: 'fra', binding: 'Paperback' },
    { ...by, title: 'Hannah Grace 2 Books Collection Set (Icebreaker, Wildfire)', language: 'eng', binding: 'Paperback' },
    { ...by, title: 'Wildfire: A Novel', language: 'en_US', binding: 'Paperback', isbn13: 'right' },
  );
  assert.equal(pickMatch({ title: 'Wildfire', author: 'Hannah Grace', language: 'eng' }, found).isbn13, 'right');
  assert.equal(pickMatch({ title: 'Wildfire', author: 'Hannah Grace', language: 'eng' }, hit(found.matches[2])).doubtful, true);
});

test('"which book couldn\'t you read?" is about the last photo', async () => {
  const { deps } = fakeDeps({ books: [{ title: 'Piranesi', author: 'Susanna Clarke', visible_text: 'PIRANESI', confidence: 'high' }], unreadable_count: 1 });
  let at = new Date('2026-12-20T12:00:00Z');
  let chatted = 0;
  deps.now = () => at;
  deps.classify = async () => ({ intent: 'unread_book', title: '' });
  deps.converse = async () => { chatted += 1; return 'Which photo?'; };
  const user = { id: 'u', email: 'dana@example.com' };
  const ask = async (text) => (await handleMessage({ user, text }, deps)).replies[0];

  await handleMessage({ user, images: [{ url: 'x' }] }, deps);
  assert.equal(await ask("which book can't you identify"), "In your last photo I couldn't read 1 book. Send me a closer photo of just that one. If it was only something in the background, never mind.");
  assert.match(await ask('איזה ספר לא הצלחת לזהות'), /^בתמונה האחרונה לא הצלחתי לקרוא: ספר אחד\./);
  assert.equal(chatted, 0);
  at = new Date('2026-12-22T12:00:00Z'); // too long ago to mean that photo
  assert.equal(await ask("which book can't you identify"), 'Which photo?');
});

test('volumes of a set are books of their own', async () => {
  const shelf = [{ title: 'Tales of the Sea: For Children', author: 'Omer Levi' }, { title: 'Saving Apollo 13', author: 'Ana Katz' }, { title: 'Winter', author: 'Dana Bar' }];
  for (const title of ['Tales of the Sea 2', 'Tales of the Sea, Vol. III', 'Tales of the Sea: For Children', 'Tales of the Sea Volume 1', 'Saving Apollo 13 The Untold Story', 'Winter: Book Two of the Seasons']) {
    const mine = !/ 2$|III/.test(title);
    assert.equal(isOnShelf({ title, author: '' }, shelf), mine, title);
  }
  const found = { found: true, title: 'Tales of the Sea: For Children', author: 'Omer Levi', matches: [{ title: 'Tales of the Sea 3', author: 'Omer Levi' }] };
  assert.equal(pickMatch({ title: 'Tales of the Sea 2', author: 'Omer Levi' }, found), null);
  assert.equal(pickMatch({ title: 'Tales of the Sea 3', author: 'Omer Levi' }, found).title, 'Tales of the Sea 3');
  // The photo of volume 2, with volume 1 on the shelf.
  let added = [];
  const deps = {
    identify: async () => ({ books: [{ title: 'Tales of the Sea 2', author: 'Omer Levi', confidence: 'high' }], unreadable_count: 0 }),
    lookup: async () => [found], existingBooks: async () => shelf, loadState: async () => ({ lang: 'en', updated_at: new Date().toISOString() }), saveState: async () => {},
    addBooks: async (_u, books) => { added = books; return { added: books, failed: [] }; },
  };
  const { replies } = await handleMessage({ user: { id: 'u', email: 'noa@example.com' }, text: '', images: [{ data: 'x' }] }, deps);
  assert.match(replies[0].text || replies[0], /✓ Added Tales of the Sea 2/);
  assert.equal(added[0].title, 'Tales of the Sea 2');
});
