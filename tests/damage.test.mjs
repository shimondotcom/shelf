// Damage cover: functions/shared/damage.ts and the steps in deposits.ts.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.DEPOSITS_ENABLED = 'true';
process.env.DAMAGE_COVER_ENABLED = 'true';
process.env.RESEND_API_KEY = 're_test';

await import('../server/client.js');
const dep = await import('../server/shared/deposits.js');
const { REPORT_DAYS, canReportDamage, dropDamageReports, forgetDamagePhotos } = await import('../server/shared/damage.js');
const { readDeposit } = await import('../server/agent/deposit.js');
const { toEnglish } = await import('../server/agent/words.js');

let mail = [];
globalThis.fetch = async (url, init) => {
  assert.match(String(url), /api\.resend\.com/, 'only email is sent in these tests');
  mail.push(JSON.parse(init.body));
  return new Response('{}');
};

const matches = (row, q) => Object.entries(q).every(([k, v]) => {
  if (v === null || typeof v !== 'object') return (row[k] ?? null) === v;
  if ('$in' in v) return v.$in.includes(row[k]);
  if ('$lte' in v) return row[k] <= v.$lte;
  return true;
});
function memory(seed = {}) {
  const tables = {};
  let n = 0;
  return new Proxy({}, { get: (_, name) => {
    const rows = (tables[name] ||= (seed[name] || []).map((r) => ({ ...r })));
    return {
      rows,
      filter: async (q) => rows.filter((r) => matches(r, q)).map((r) => ({ ...r })),
      get: async (id) => { const r = rows.find((x) => x.id === id); if (!r) throw new Error('not found'); return { ...r }; },
      create: async (d) => { const r = { id: `r${++n}`, ...d }; rows.push(r); return { ...r }; },
      update: async (id, d) => ({ ...Object.assign(rows.find((r) => r.id === id), d) }),
    };
  } });
}
const apiFor = (entities) => ({ asServiceRole: { entities } });
const stripe = () => {
  const intents = [];
  const fn = async (method, path, params) => {
    if (method === 'GET') return { data: intents };
    const pi = { id: 'pi_1', ...params, status: 'succeeded' };
    intents.push(pi);
    return pi;
  };
  return Object.assign(fn, { intents });
};
const deposit = {
  id: 'd1', status: 'active', covers_damage: true, book_id: 'b1', book_title: 'Piranesi', lending_request_id: 'req1',
  lender_email: 'dana@example.com', lender_name: 'Dana', borrower_email: 'sam@example.com', borrower_name: 'Sam', amount: 7000, currency: 'ils',
  stripe_customer_id: 'cus_1', stripe_payment_method_id: 'pm_1',
};
const back = { id: 'b1', title: 'Piranesi', status: 'available', borrower_email: null };
const days = (n) => new Date(Date.now() + n * 864e5);
// The book is returned, then the lender reports it.
async function reported(extra = {}) {
  mail = [];
  const e = memory({ Deposit: [{ ...deposit, ...extra.deposit }], Book: [back], User: [{ id: 'a', role: 'admin', email: 'admin@example.com' }] });
  await dep.releaseForBook(e, 'b1');
  const r = await dep.reportDamage(apiFor(e), e.Deposit.rows[0], { note: ' Soaked ', photo: 'd1/x.jpg' });
  return { e, r, d: e.Deposit.rows[0] };
}

test('only deposits asked for while it is on cover damage', async () => {
  const ask = (e) => dep.askForDeposit(apiFor(e), {
    request: { id: 'req1', requester_email: 'sam@example.com' }, book: back, lender: { email: 'dana@example.com', locale: 'he' }, lenderEmail: 'dana@example.com', amount: 70,
  });
  assert.equal((await ask(memory())).deposit.covers_damage, true);
  process.env.DAMAGE_COVER_ENABLED = '';
  assert.equal('covers_damage' in (await ask(memory())).deposit, false);
  assert.equal(dep.damageCovered(), false);
  process.env.DAMAGE_COVER_ENABLED = 'true';
  const { r } = await reported({ deposit: { covers_damage: false } });
  assert.equal(r.status, 409);
});

test('saving a card never means agreeing to pay for damage', async () => {
  const text = async (covers_damage) => {
    let sent;
    await dep.startCard(apiFor(memory()), { ...deposit, covers_damage }, async (_, path, p) => { sent = p; return { url: 'x' }; });
    return sent.custom_text.submit.message;
  };
  assert.equal(await text(true), await text(false));
  assert.doesNotMatch(await text(true), /damage/);
});

test('damage can be reported once, within a week of the return', async () => {
  const { e, r, d } = await reported();
  assert.equal(r.deposit.status, 'claimed');
  assert.equal(d.damage_note, 'Soaked');
  assert.equal(mail.length, 1);
  assert.deepEqual(mail[0].to, ['sam@example.com']);
  assert.equal((await dep.reportDamage(apiFor(e), d, { photo: 'x' })).status, 409);
  const released = { ...deposit, status: 'released', damage_until: days(REPORT_DAYS).toISOString().slice(0, 10) };
  assert.equal(canReportDamage(released), true);
  assert.equal(canReportDamage(released, days(REPORT_DAYS + 1)), false);
  assert.equal(canReportDamage({ ...released, status: 'active' }), false);
});

test('the card is charged when the borrower agrees, once, although the book is back', async () => {
  const { e, d } = await reported();
  const s = stripe();
  await dep.charge(apiFor(e), d, s);
  await dep.chargeDue(apiFor(e), s, days(8));
  assert.equal(s.intents.length, 1);
  assert.equal(s.intents[0].amount, 7000);
  assert.match(s.intents[0].description, /damaged/);
  assert.equal(e.Deposit.rows[0].status, 'charged');
});

test('a week without an answer charges nothing, and the lender hears it is between the two', async () => {
  const { e } = await reported();
  const s = stripe();
  await dep.chargeDue(apiFor(e), s, days(6.9));
  assert.equal(e.Deposit.rows[0].status, 'claimed');
  mail = [];
  await dep.chargeDue(apiFor(e), s, days(7.1));
  await dep.chargeDue(apiFor(e), s, days(30));
  assert.equal(s.intents.length, 0);
  assert.equal(e.Deposit.rows[0].status, 'released');
  assert.deepEqual(mail.map((m) => m.to), [['dana@example.com']]);
  assert.match(mail[0].html, /between the two of you/);
});

test('a no closes the report, and nobody at Shelf is asked to decide', async () => {
  const { e, d } = await reported();
  mail = [];
  await dep.settleDamage(apiFor(e), d, ' It was like that ');
  const s = stripe();
  await dep.chargeDue(apiFor(e), s, days(30));
  assert.equal(s.intents.length, 0);
  assert.equal(e.Deposit.rows[0].status, 'released');
  assert.equal(e.Deposit.rows[0].damage_answer, 'It was like that');
  assert.equal(canReportDamage(e.Deposit.rows[0]), false);
  assert.deepEqual(mail.map((m) => m.to), [['dana@example.com']]);
});

test('only the two of them see the photos and the words', async () => {
  const { d } = await reported();
  for (const who of ['dana@example.com', 'sam@example.com']) {
    assert.equal(dep.view(d, who).damage_note, 'Soaked');
    assert.equal(dep.view(d, who).has_photos, true);
  }
  assert.equal(dep.view(d, 'admin@example.com').damage_note, null);
  assert.equal(dep.view(d, 'admin@example.com').has_photos, false);
});

test('a later loan of the same book does not touch the report', async () => {
  const { e } = await reported();
  assert.equal(await dep.openDepositForBook(e, { ...back, borrower_email: 'sam@example.com' }), null);
  assert.deepEqual(await dep.releaseForBook(e, 'b1'), []);
  assert.equal(e.Deposit.rows[0].status, 'claimed');
});

test('a book that never came back still works as before', async () => {
  const e = memory({ Deposit: [{ ...deposit, status: 'claimed', claimed_at: days(-8).toISOString() }], Book: [back] });
  const s = stripe();
  await dep.chargeDue(apiFor(e), s);
  assert.equal(s.intents.length, 0); // it came back meanwhile
  assert.equal(e.Deposit.rows[0].status, 'released');
});

test('photos and words go when nothing can be decided any more', async () => {
  const removed = [];
  const bucket = { remove: async (paths) => { removed.push(...paths); return {}; } };
  const rows = [
    { id: 'open', status: 'released', damage_until: days(2).toISOString().slice(0, 10), before_photo: 'open/a.jpg' },
    { id: 'past', status: 'released', damage_until: days(-2).toISOString().slice(0, 10), before_photo: 'past/a.jpg' },
    { id: 'closed', status: 'released', claim_kind: 'damage', settled_at: days(-31).toISOString(), damage_photo: 'closed/a.jpg', damage_note: 'x', damage_answer: 'y' },
    { id: 'recent', status: 'released', claim_kind: 'damage', settled_at: days(-3).toISOString(), damage_photo: 'recent/a.jpg' },
    { id: 'new', status: 'charged', charged_at: days(-10).toISOString(), damage_photo: 'new/a.jpg' },
    { id: 'old', status: 'charged', charged_at: days(-181).toISOString(), damage_photo: 'old/a.jpg' },
  ];
  const e = memory({ Deposit: rows });
  assert.equal(await forgetDamagePhotos(e, bucket), 3);
  assert.deepEqual(removed.sort(), ['closed/a.jpg', 'old/a.jpg', 'past/a.jpg']);
  assert.equal(e.Deposit.rows[2].damage_answer, null);
});

test('a lender who deletes their account drops their reports', async () => {
  const { e } = await reported();
  await dropDamageReports(e, 'dana@example.com');
  assert.equal(e.Deposit.rows[0].status, 'released');
  assert.equal(canReportDamage(e.Deposit.rows[0]), false);
});

test('"damaged" is understood in every language, as the reply tells people to write it', () => {
  for (const s of ['damaged', 'It came back damaged', 'she returned it ruined', 'פגום', 'הספר חזר פגום']) assert.equal(readDeposit(s)?.kind, 'damaged', s);
  for (const [lang, s] of Object.entries({ ar: 'تالف', es: 'dañado', fr: 'abîmé', de: 'beschädigt', hi: 'खराब', pt: 'danificado', zh: '损坏' })) {
    assert.equal(readDeposit(toEnglish(s, lang)?.text ?? s)?.kind, 'damaged', lang);
  }
  assert.notEqual(readDeposit('she never returned it')?.kind, 'damaged');
});
