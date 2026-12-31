// Dewey in Arabic, Spanish, French, German, Hindi, Portuguese and Chinese: what people write
// (server/agent/words.js), the language he answers in (lang.js), and that every word he
// tells people to write is one he understands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../server/agent/conversation.js';
import { OPENER } from '../server/agent/reading.js';
import { chooseLang, detectLang, REPLIES } from '../server/agent/lang.js';
import { parseConfirmation } from '../server/agent/parse.js';
import { readCommand } from '../server/agent/invite.js';
import { readDeposit } from '../server/agent/deposit.js';
import { toEnglish } from '../server/agent/words.js';
import { readLanguage } from '../server/agent/language.js';
import { groupMessage, inviteLang, joinPage, joinText, JOIN_WORDS, readJoinCode } from '../server/shared/invites.js';
import { askToBorrow, listBooks } from '../src/lib/dewey.js';
import { TEMPLATES, templateContent } from '../server/shared/whatsappTemplates.js';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { render } = await import('../api/join/[code].js');
const { alertCommand } = await import('../server/agent/alerts.js');

const LANGS = ['ar', 'de', 'es', 'fr', 'hi', 'pt', 'zh'];

const SAID = {
  ar: {
    hi: 'مرحبا ديوي', who: 'هل لدى أحد "الأيام"؟', title: 'الأيام', yes: 'نعم', no: 'لا', books: 'كتب', find: 'بحث', lend: 'إعارة', more: 'المزيد', undo: 'تراجع',
    invite: 'دعوة', inviteTo: 'دعوة إلى قراء حيفا', group: 'إنشاء مجموعة قراء حيفا', club: 'قراء حيفا', remove: 'إزالة قراء حيفا', leave: 'مغادرة قراء حيفا',
    twoNo: '2 لا', oneIs: '1 هو الأيام', both: 'نعم، 2 لا', deposit: 'تأمين ٥٠', card: 'بطاقة', back: 'لم يعد الكتاب', stop: 'توقف', start: 'ابدأ', disconnect: 'فصل',
  },
  es: {
    hi: '¡Hola, Dewey!', who: '¿Alguien tiene Rayuela?', title: 'Rayuela', yes: 'Sí', no: 'no', books: 'libros', find: 'buscar', lend: 'prestar', more: 'más', undo: 'deshacer',
    invite: 'invitar', inviteTo: 'invitar a Lectores de Lima', group: 'crear grupo Lectores de Lima', club: 'Lectores de Lima', remove: 'quitar a Lectores de Lima', leave: 'salir de Lectores de Lima',
    twoNo: '2 no', oneIs: '1 es Rayuela', both: 'sí, 2 no', deposit: 'depósito de 50', card: 'tarjeta', back: 'Ana nunca me devolvió el libro', stop: 'parar', start: 'activar', disconnect: 'desconectar',
  },
  fr: {
    hi: 'Bonjour Dewey', who: 'Est-ce que quelqu’un a « La Peste » ?', title: 'La Peste', yes: 'Oui !', no: 'non', books: 'livres', find: 'chercher', lend: 'prêter', more: 'suite', undo: 'annuler',
    invite: 'inviter', inviteTo: 'inviter dans Les Lectrices', group: 'créer un groupe Les Lectrices', club: 'Les Lectrices', remove: 'retirer Les Lectrices', leave: 'quitter Les Lectrices',
    twoNo: '2 non', oneIs: '1 est La Peste', both: 'oui, 2 non', deposit: 'caution 50', card: 'carte', back: 'elle ne l’a jamais rendu', stop: 'arrêter', start: 'réactiver', disconnect: 'déconnecter',
  },
  de: {
    hi: 'Hallo Dewey!', who: 'Hat jemand „Momo“?', title: 'Momo', yes: 'Ja!', no: 'nein', books: 'Bücher', find: 'suchen', lend: 'verleihen', more: 'mehr', undo: 'rückgängig',
    invite: 'einladen', inviteTo: 'einladen in Lesekreis Nord', group: 'Gruppe erstellen Lesekreis Nord', club: 'Lesekreis Nord', remove: 'Lesekreis Nord entfernen', leave: 'Lesekreis Nord verlassen',
    twoNo: '2 nein', oneIs: '1 ist Momo', both: 'ja, 2 nein', deposit: 'Kaution 50 €', card: 'Karte', back: 'Sie hat das Buch nie zurückgegeben', stop: 'stopp', start: 'aktivieren', disconnect: 'trennen',
  },
  hi: {
    hi: 'नमस्ते ड्यूई', who: 'किसी के पास गोदान है?', title: 'गोदान', yes: 'हाँ', no: 'नहीं', books: 'किताबें', find: 'खोजें', lend: 'उधार दें', more: 'और', undo: 'वापस लें',
    invite: 'बुलाएँ', inviteTo: 'बुलाएँ पुस्तक मंडली', group: 'समूह बनाएँ पुस्तक मंडली', club: 'पुस्तक मंडली', remove: 'हटाएँ पुस्तक मंडली', leave: 'छोड़ें पुस्तक मंडली',
    twoNo: '२ नहीं', oneIs: '1 गोदान है', both: 'हाँ, 2 नहीं', deposit: 'जमानत 50', card: 'कार्ड', back: 'किताब कभी नहीं लौटाई', stop: 'बंद करें', start: 'चालू करें', disconnect: 'डिस्कनेक्ट',
  },
  pt: {
    hi: 'Oi Dewey', who: 'Alguém tem Dom Casmurro?', title: 'Dom Casmurro', yes: 'sim', no: 'não', books: 'livros', find: 'buscar', lend: 'emprestar', more: 'mais', undo: 'desfazer',
    invite: 'convidar', inviteTo: 'convidar para Leitores do Rio', group: 'criar grupo Leitores do Rio', club: 'Leitores do Rio', remove: 'remover Leitores do Rio', leave: 'sair de Leitores do Rio',
    twoNo: '2 não', oneIs: '1 é Dom Casmurro', both: 'sim, 2 não', deposit: 'caução de 50', card: 'cartão', back: 'ele não devolveu o livro', stop: 'parar', start: 'ativar', disconnect: 'desconectar',
  },
  zh: {
    hi: '你好 Dewey', who: '谁有《活着》？', title: '活着', yes: '好的', no: '不', books: '书', find: '找书', lend: '借出', more: '更多', undo: '撤销',
    invite: '邀请', inviteTo: '邀请到北京读书', group: '建群北京读书', club: '北京读书', remove: '移除北京读书', leave: '退出北京读书',
    twoNo: '2 不', oneIs: '1 是活着', both: '是，2 不', deposit: '押金 50', card: '银行卡', back: '书一直没还', stop: '停止', start: '开启', disconnect: '断开',
  },
};

function chat() {
  let state = null;
  const asked = [];
  const deps = {
    loadState: async () => state, saveState: async (_u, s) => { state = JSON.parse(JSON.stringify(s)); }, shelfUrl: () => 'https://shelf.is/s',
    findBooks: async (_u, q) => { asked.push(q.title); return { mine: [{ book_id: 'b1', title: q.title, owner: 'Sam', source: 'friend', status: 'available' }], elsewhere: 0 }; },
    requestBorrow: async () => {},
  };
  const say = async (text, extra = {}) => (await handleMessage({ user: { id: 'u', email: 'd@example.com', ...extra }, text }, deps)).replies;
  return { say, deps, asked, state: () => state };
}

for (const lang of LANGS) {
  const s = SAID[lang];
  const R = REPLIES[lang];
  const english = (text) => toEnglish(text, lang)?.text ?? text;

  test(`${lang}: asking for a book, in their language throughout`, async () => {
    const c = chat();
    const [hello] = await c.say(s.hi);
    assert.equal(hello, `${R[Object.keys(R).find((k) => k.startsWith("Hi, I'm Dewey 🤓, Shelf's") && k.includes('your page'))]}\n\n${R[OPENER]}`);
    const [found] = await c.say(s.who);
    assert.equal(found, R['📚 {who} has {name}. Want me to ask to borrow it?'].replace('{who}', 'Sam').replace('{name}', s.title));
    assert.deepEqual(c.asked, [s.title]);
    assert.ok((await c.say(s.yes))[0].text.includes(s.title));
    // Tapping "find", then a bare title in Latin letters, doesn't change the language.
    assert.equal((await c.say(s.find))[0], R["Tell me a title or an author, and I'll see who has it."]);
    assert.ok((await c.say('Dune'))[0].startsWith('📚'));
    assert.equal(c.state().lang, lang);
    assert.equal((await c.say(s.no))[0], R["OK, I won't ask."]);
    assert.equal((await c.say(s.lend))[0].text, R[Object.keys(R).find((k) => k.startsWith('Send me a photo of your books') && k.includes('friends and groups'))]);
  });

  test(`${lang}: commands`, () => {
    const cmd = (text, state) => readCommand(english(text), state);
    assert.deepEqual(cmd(s.books), { type: 'books' });
    assert.deepEqual(cmd(s.more, { browse: {} }), { type: 'more' });
    assert.deepEqual(cmd(s.undo, { last_join: {} }), { type: 'undo' });
    assert.deepEqual(cmd(s.undo, { naming_group: true }), { type: 'cancel_group' });
    assert.deepEqual(cmd(s.invite), { type: 'invite' });
    assert.deepEqual(cmd(s.inviteTo), { type: 'invite_group', name: s.club });
    assert.deepEqual(cmd(s.group), { type: 'start_group', name: s.club });
    assert.deepEqual(cmd(s.remove), { type: 'remove', name: s.club });
    assert.deepEqual(cmd(s.leave), { type: 'leave', name: s.club });
    assert.equal(alertCommand(s.stop), 'stop');
    assert.equal(alertCommand(s.start), 'start');
    assert.equal(alertCommand('STOP'), 'stop');
    for (const [en, channel] of [['OK, borrow requests and due dates will come only here.', 'both'], ['You get these by email too.', 'whatsapp']]) {
      const [, first, second] = R[Object.keys(R).find((k) => k.startsWith(en))].replace(/„([^“]*)“/g, '"$1"').match(/["“«]\s?([^"”»]+?)\s?["”»](?:[^"“«]*["“«]\s?([^"”»]+?)\s?["”»])?/);
      assert.equal(alertCommand(first), channel, first);
      if (second) assert.equal(alertCommand(second), 'email', second);
    }
    assert.equal(english(s.disconnect), 'disconnect');
    assert.deepEqual(readDeposit(english(s.deposit)), { kind: 'ask', amount: 50 });
    assert.deepEqual(readDeposit(english(s.card)), { kind: 'card' });
    assert.deepEqual(readDeposit(english(s.back)), { kind: 'not_back' });
  });

  test(`${lang}: answers about unsure books`, () => {
    const p = (t) => parseConfirmation(t, 3).actions;
    assert.deepEqual(p(s.yes), [{ kind: 'accept_rest' }]);
    assert.deepEqual(p(s.no), [{ kind: 'reject_rest' }]);
    assert.deepEqual(p(s.twoNo), [{ kind: 'reject', n: 2 }]);
    assert.deepEqual(p(s.oneIs), [{ kind: 'correct', n: 1, text: s.title }]);
    assert.deepEqual(p(s.both), [{ kind: 'accept_rest' }, { kind: 'reject', n: 2 }]);
  });

  test(`${lang}: the invite link joins, and answers in its language`, () => {
    // Names in any script, and the short text of links sent before.
    const texts = [{}, { from: 'Sam' }, { from: 'דנה' }, { from: '小明' }, { group: s.club }, { group: 'Hola Books' }].map((who) => joinText('AB23CD45', lang, who));
    for (const text of [...texts, `${JOIN_WORDS[lang]} AB23CD45`]) {
      assert.equal(readJoinCode(text), 'AB23CD45', text);
      assert.equal(chooseLang(text), lang, text);
      assert.equal(chooseLang(text, { lang: 'he' }), lang, text);
    }
    assert.match(texts[1], /Sam/);
    assert.ok(groupMessage('AB23CD45', s.club, lang).includes(s.club));
  });

  test(`${lang}: what the page of books types into the chat`, () => {
    assert.equal(english(askToBorrow({ title: `${s.title}: 2`, author: '' }, lang)), `anyone have ${s.title}`);
    assert.equal(english(askToBorrow({ title: 'Dune', author: 'Frank Herbert' }, lang)), 'anyone have Dune by Frank Herbert');
    assert.deepEqual(readCommand(english(listBooks(lang))), { type: 'books' });
  });

  test(`${lang}: every word he says to write is understood`, () => {
    const quoted = /["“«]\s?([^"”»{}]+?)\s?["”»]/g;
    const unknown = [];
    for (const [en, reply] of Object.entries(R)) {
      if (/on your Shelf dashboard/.test(en)) continue; // the name of a button on the website
      if (en.startsWith('You can also just tell me things')) continue; // ordinary sentences, which the model reads
      if (/on My shelf: press/.test(en)) continue; // buttons on the website, and a sentence the model reads
      for (const [, word] of reply.replace(/„([^“]*)“/g, '"$1"').matchAll(quoted)) {
        if (/^(?:STOP|START|no|link|\d no|\d, \d)$/.test(word)) continue; // read as they are
        // Some are the start of a command ("invite to" and a name).
        if (!toEnglish(word, lang) && !toEnglish(`${word}${lang === 'zh' ? '' : ' '}Abc`, lang)) unknown.push(word);
      }
    }
    assert.deepEqual(unknown, []);
  });

  test(`${lang}: buttons fit, and need no approval`, () => {
    for (const kind of ['know_them', 'lend_unknown', 'handover_unknown', 'handover', 'handover_latest', 'handover_pickup', 'handover_meet', 'group_added_books']) {
      assert.ok(TEMPLATES[kind].sessionOnly);
      for (const a of templateContent(kind, lang).types['twilio/quick-reply'].actions) assert.ok(a.title && a.title.length <= 20, `${a.title}`);
    }
  });
}

test('an English invite link does not make the chat English', () => {
  for (const who of [{}, { from: 'דנה' }, { group: 'Lectores de Lima' }]) assert.equal(inviteLang(joinText('AB23CD45', 'en', who)), null);
  assert.equal(chooseLang(joinText('AB23CD45', 'en', { from: 'דנה' }), {}, { locale: 'fr' }), 'fr');
  assert.equal(inviteLang('Hey, Sam sent me. AB23CD45'), undefined);
});

test('the invite page speaks the language of whoever shared the link', async () => {
  const user = { id: 'u', email: 's@x.com', full_name: 'Sam Lee', dewey_code: 'SAMSAM22' };
  const db = { User: { filter: async () => [user] }, LendingGroup: { filter: async () => [] } };
  const page = async () => joinPage(db, 'SAMSAM22');
  user.locale = 'pt';
  assert.equal((await page()).locale, 'pt');
  user.agent_state = { lang: 'ar' };
  const ar = await page();
  assert.equal(decodeURIComponent(ar.chatUrl.split('text=')[1]), joinText('SAMSAM22', 'ar', { from: 'Sam' }));
  assert.match(render(ar), /lang="ar" dir="rtl"/);
});

test('which language a message is in', () => {
  for (const [text, lang] of [
    ['anyone have Les Misérables?', 'en'], ['Les Misérables', null], ['Cien años de soledad', null], ['ok', null], ['Dune', null], ['invite', 'en'],
    ['quiero un libro', 'es'], ['je cherche un livre', 'fr'], ['quero um livro', 'pt'], ['ich suche ein Buch', 'de'], ['The Cat in the Hat', null], ['Krieg und Frieden', null], ['मुझे किताब चाहिए', 'hi'], ['我想看书', 'zh'], ['أريد كتابا', 'ar'], ['רוצה ספר', 'he'],
  ]) assert.equal(detectLang(text), lang, text);
  // Words that Spanish and Portuguese share follow the conversation.
  assert.equal(toEnglish('amigos', 'pt').lang, 'pt');
  assert.equal(toEnglish('amigos', 'es').lang, 'es');
  assert.equal(chooseLang('Dune', {}, { locale: 'fr' }), 'fr');
  // English stays English.
  for (const text of ['remove dana', 'invite', 'yes', 'no', 'books', 'anyone have Piranesi?', 'more', 'start a group for Readers']) assert.equal(toEnglish(text, 'en'), null, text);
});

test('an author after "de" is split off only when the whole title is not found', async () => {
  const c = chat();
  c.deps.findBooks = async (_u, q) => ({ mine: q.title === 'Rayuela' && q.author === 'Julio Cortázar' ? [{ book_id: 'b', title: 'Rayuela', owner: 'Sam', source: 'friend', status: 'available' }] : [], elsewhere: 0 });
  assert.match((await c.say('¿alguien tiene Rayuela de Julio Cortázar?'))[0], /Sam tiene Rayuela/);
  assert.match((await c.say('¿alguien tiene La casa de Bernarda Alba?'))[0], /tiene La casa de Bernarda Alba todavía/);
});

test('a clear sentence decides the language, whatever the chat was in', () => {
  for (const [text, lang] of [
    ['Now page 149', 'en'], ['Why are you writing Hebrew', 'en'], ["I'm on page 12", 'en'], ['who has ספר הזוהר?', 'en'], ['Now page 30 of בראשית', 'en'],
    ['למי יש The Power of Now', 'he'], ['How to Win Friends יש למישהו?', 'he'], ['עכשיו עמוד 149', 'he'], ['أنا في صفحة 149', 'ar'], ['ahora voy por la página 149', 'es'],
    ['maintenant je suis à la page 149', 'fr'], ['jetzt bin ich auf Seite 149', 'de'], ['agora estou na página 149', 'pt'], ['अब मैं पेज 149 पर हूँ', 'hi'], ['我现在看到第149页', 'zh'],
  ]) for (const before of ['en', 'he', 'es', 'fr', 'zh']) assert.equal(chooseLang(text, { lang: before }), lang, `${text} after ${before}`);
  // A number, a title and "ok" say nothing, so the chat goes on as it was.
  for (const text of ['142', 'ok', 'Dune', '👍', '']) assert.equal(chooseLang(text, { lang: 'he' }), 'he', text);
});

test('"English please" and "why are you writing Hebrew"', () => {
  const ask = (text, lang) => readLanguage(text, { lang });
  for (const [text, lang] of [
    ['English please', 'en'], ['English', 'en'], ['can you write in English?', 'en'], ['Hebrew please', 'he'], ['do you speak Hebrew?', 'he'], ['אנגלית בבקשה', 'en'], ['אפשר בעברית?', 'he'], ['תכתוב לי באנגלית', 'en'],
    ['بالعربية من فضلك', 'ar'], ['en español por favor', 'es'], ['¿hablas español?', 'es'], ['en français s’il vous plaît', 'fr'], ['auf Deutsch bitte', 'de'], ['em português por favor', 'pt'],
    ['हिंदी में लिखो', 'hi'], ['请用中文', 'zh'], ['说中文可以吗？', 'zh'],
  ]) assert.deepEqual(ask(text, lang === 'he' ? 'en' : 'he'), { lang, sorry: false }, text);
  for (const [text, before, lang] of [
    ['Why are you writing Hebrew', 'he', 'en'], ['why are you writing to me in Hebrew?', 'he', 'en'], ["I don't speak Hebrew", 'he', 'en'], ['no Hebrew', 'he', 'en'], ['English, not Hebrew', 'he', 'en'],
    ["why don't you write in English?", 'he', 'en'], ['Why are you writing Hebrew', 'en', 'en'], ['למה אתה כותב באנגלית?', 'en', 'he'], ['لماذا تكتب بالعبرية؟', 'he', 'ar'],
    ['¿Por qué me escribes en hebreo?', 'he', 'es'], ['pourquoi écrivez-vous en hébreu ?', 'he', 'fr'], ['Warum schreibst du Hebräisch?', 'he', 'de'], ['por que você está escrevendo em hebraico?', 'he', 'pt'],
    ['आप हिब्रू में क्यों लिख रहे हैं?', 'he', 'hi'], ['你为什么用希伯来语写？', 'he', 'zh'],
  ]) assert.deepEqual(ask(text, before), { lang, sorry: true }, text);
  assert.deepEqual(ask('למה אתה כותב בעברית?', 'he'), { lang: null, sorry: true });
  for (const text of ['anyone have a Hebrew dictionary?', 'English Passengers', 'who has The French Lieutenant’s Woman', 'books in Hebrew', 'why is this book in Hebrew', 'ספרים בעברית', 'invite to Spanish Readers', 'yes', '42', '']) assert.equal(ask(text, 'he'), null, text);
});

test('he switches, says so briefly, and keeps the open question', async () => {
  let state = { lang: 'he', reading: { ask: 'page', id: 'r', at: 1 } };
  const kinds = [];
  const deps = { loadState: async () => state, saveState: async (_u, s) => { state = s; }, record: async (_u, e) => kinds.push(e.kind), classify: async () => ({ intent: 'other', written_in: 'en' }) };
  const say = async (text) => (await handleMessage({ user: { id: 'u', email: 'd@x.com', locale: 'en' }, text }, deps)).replies;
  assert.deepEqual(await say('Why are you writing Hebrew'), ["Sorry about that! I'll write in English. I always answer in the language you write in."]);
  assert.equal(state.lang, 'en');
  assert.equal(state.reading.ask, 'page');
  assert.match((await say('Hebrew please'))[0], /^בטח!/);
  assert.equal(state.lang, 'he');
  assert.deepEqual(kinds, ['language', 'language']);
  // Words he doesn't know: the model says which language they're in.
  assert.match((await say('blorp fizzle wump'))[0], /^Sorry, I didn't follow/);
  // Longer ones are the model's to read.
  deps.classify = async () => ({ intent: 'language', language: 'en', written_in: 'en' });
  state = { lang: 'he' };
  assert.match((await say('hmm could we maybe continue this chat in English from here onwards'))[0], /I'll write in English/);
  assert.equal(state.lang, 'en');
});
