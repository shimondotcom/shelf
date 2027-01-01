// Invite links that open WhatsApp: the friend links and group links behind both Dewey
// (server/agent/inviteDeps.js) and the website (functions/getInviteLink.ts).
//
// A link is https://shelf.is/join/<code>. It opens WhatsApp with a message to Dewey typed in
// (joinText). Pressing send gives the sender an account (WhatsApp proves the number is
// theirs) and then:
//   - a friend link connects them with the person whose link it is
//   - a group link puts them in the group, and only there: members don't become friends
//
// Codes live in the `extra` field dewey_code of users and lending_groups.
//
// `entities` is a service-role entity client.
import { apart, farLibraries } from "./area.ts";
import { booksAround } from "./nearby.ts";
import { goalOf, isClosed, progress } from "./groupGoal.ts";
import { tellAdminsJoined } from "./groupJoins.ts";
import { adminCount, groupSharedBooks, normEmail, publicName, upsertActiveMember } from "./groups.ts";
import { allPartners, shelfName, withPartners } from "./household.ts";
import { userLang } from "./emailLanguage.ts";
import { invitesLeft, letInByFriend, letInByGroup } from "./inviteOnly.ts";
import { sendAlert } from "./whatsappAlerts.ts";
import { guessZone, sureZone } from "./nudges.ts";
import { deweyNumber } from "./whatsapp.ts";

// No 0/O, 1/I/L: people may type these by hand. Always at least one digit, so that
// "join something" in an ordinary sentence is never taken for a code.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const CODE_LENGTH = 8;

export function newCode() {
  const alphabet = LETTERS + DIGITS;
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH * 4));
    // Drop bytes past the last full multiple, so every character is equally likely.
    const code = [...bytes].filter((b) => b < 256 - (256 % alphabet.length))
      .slice(0, CODE_LENGTH).map((b) => alphabet[b % alphabet.length]).join("");
    if (code.length === CODE_LENGTH && /\d/.test(code)) return code;
  }
}

// The first word of the message in links sent before December 25, 2026: "Join <code>".
export const JOIN_WORDS = {
  en: "Join", he: "הצטרפות", ar: "انضمام", es: "Unirme", fr: "Rejoindre", de: "Beitreten", hi: "जुड़ें", pt: "Entrar", zh: "加入",
};
const JOIN = new RegExp(`^(?:(?:hi|hey|hello|hola|bonjour|hallo|oi|היי|הי|שלום|مرحبا|नमस्ते|你好)?[\\s,!]*(?:dewey|דיואי|ديوي|ड्यूई)?[\\s,!]*)?(?:${Object.values(JOIN_WORDS).join("|")})[\\s:]+([a-z0-9]{8})(?![a-z0-9])`.normalize("NFC"), "i");

// The code in a message from an invite link. People also edit the text around the code,
// or send only the code.
export function readJoinCode(text) {
  const t = String(text || "").normalize("NFC").trim();
  const m = t.match(JOIN)
    || t.match(/(?:\bcode|einladungscode|קוד(?: ההזמנה)?(?: שלי)?)(?:\s+(?:is|הוא))?[\s:"“״*]+([a-z0-9]{8})(?![a-z0-9])/i)
    || t.match(/(?<![A-Za-z0-9-])(?=[A-Z0-9]*[A-Z])([A-HJKMNP-Z2-9]{8})(?![A-Za-z0-9-])/);
  return m && /\d/.test(m[1]) ? m[1].toUpperCase() : null;
}

// wa.me garbles emoji, and a group's name can have one.
const plain = (s) => String(s || "").replace(/[\u{10000}-\u{10FFFF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
const firstName = (user) => plain(publicName(user.full_name, "")).split(" ")[0];

// What the new person sends Dewey, so it has to make sense to them. {why} is who or what
// invited them. The code comes last: that part says which language the link is in.
const INVITED = {
  en: {
    friend: "{name} invited me to Shelf",
    group: "I'd like to join {group} on Shelf",
    plain: "I was invited to Shelf",
    text: "Hi Dewey! {why}. My invite code is {code}",
  },
  he: {
    friend: "קיבלתי הזמנה ל-Shelf מ{name}",
    group: "אשמח להצטרף ל\"{group}\" ב-Shelf",
    plain: "קיבלתי הזמנה ל-Shelf",
    text: "היי דיואי! {why}. קוד ההזמנה שלי: {code}",
  },
  ar: {
    friend: "دعاني {name} إلى Shelf",
    group: "أود الانضمام إلى {group} على Shelf",
    plain: "تلقيت دعوة إلى Shelf",
    text: "مرحبا ديوي! {why}. رمز دعوتي: {code}",
  },
  es: {
    friend: "{name} me invitó a Shelf",
    group: "Quiero unirme a {group} en Shelf",
    plain: "Me invitaron a Shelf",
    text: "¡Hola, Dewey! {why}. Mi código de invitación es {code}",
  },
  fr: {
    friend: "{name} m'a invité sur Shelf",
    group: "Je voudrais rejoindre {group} sur Shelf",
    plain: "J'ai reçu une invitation pour Shelf",
    text: "Bonjour Dewey ! {why}. Mon code d'invitation : {code}",
  },
  de: {
    friend: "{name} hat mich zu Shelf eingeladen",
    group: "Ich möchte bei {group} auf Shelf mitmachen",
    plain: "Ich habe eine Einladung zu Shelf bekommen",
    text: "Hallo Dewey! {why}. Mein Einladungscode: {code}",
  },
  hi: {
    friend: "{name} ने मुझे Shelf पर बुलाया है",
    group: "मैं Shelf पर {group} से जुड़ना चाहता/चाहती हूँ",
    plain: "मुझे Shelf पर बुलाया गया है",
    text: "नमस्ते ड्यूई! {why}। मेरा आमंत्रण कोड: {code}",
  },
  pt: {
    friend: "{name} me convidou para o Shelf",
    group: "Quero entrar em {group} no Shelf",
    plain: "Recebi um convite para o Shelf",
    text: "Oi Dewey! {why}. Meu código de convite é {code}",
  },
  zh: {
    friend: "{name} 邀请我加入 Shelf",
    group: "我想加入 Shelf 上的 {group}",
    plain: "我收到了 Shelf 的邀请",
    text: "你好 Dewey！{why}。我的邀请码：{code}",
  },
};

// from: the first name of whoever invited them. group: the group's name.
export function joinText(code, locale = "en", { from = "", group = "" } = {}) {
  const c = INVITED[locale] || INVITED.en;
  let [name, club] = [plain(from), plain(group)];
  if (locale === "he" && name && !/^[א-ת]/.test(name)) name = `-${name}`;
  const why = club ? c.group.replace("{group}", () => club) : name ? c.friend.replace("{name}", () => name) : c.plain;
  return c.text.replace("{why}", () => why).replace("{code}", code);
}

// The language of a text an invite link typed in, whatever the names in it are written in.
// English counts as unknown (null): it doesn't mean the new person wants English.
// undefined: they wrote it themselves.
export function inviteLang(text) {
  const t = String(text || "").normalize("NFC").toLowerCase();
  for (const lang of Object.keys(INVITED)) {
    const ending = INVITED[lang].text.split("{why}")[1].replace("{code}", "").replace(/^[.。।\s]+/, "").trim();
    const old = new RegExp(`(?:^|[\\s,!])${JOIN_WORDS[lang]}[\\s:]+[a-z0-9]{8}(?![a-z0-9])`.normalize("NFC"), "i");
    if (t.includes(ending.normalize("NFC").toLowerCase()) || old.test(t)) return lang === "en" ? null : lang;
  }
  return undefined;
}

// Short enough to forward. api/join/[code].js opens WhatsApp from it with joinText typed in.
export const joinLink = (code) => `${Deno.env.get("APP_URL") || "https://shelf.is"}/join/${code}`;

// Behind that link: who invited them, and the chat with Dewey it opens. A code that isn't
// in use still opens the chat, where Dewey explains.
export async function joinPage(entities, rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return null;
  const { inviter, group } = await findCode(entities, code);
  const [host] = inviter ? [inviter] : group ? await entities.User.filter({ email: group.owner_email }, null, 1) : [];
  const locale = host?.agent_state?.lang || userLang(host);
  const from = inviter && !inviter.disabled ? firstName(inviter) : "";
  const club = group?.join_link_active ? plain(group.name) : "";
  const text = encodeURIComponent(joinText(code, locale, { from, group: club }));
  return { locale, from, group: club, photo: (club && group.photo_url) || null, chatUrl: `https://wa.me/${deweyNumber()}?text=${text}` };
}

// Forwarded to friends, so it's in the sender's own language (the chat's, or users.locale).
const FRIEND = {
  en: "Let's borrow each other's books on Shelf. Tap this and press send, and we'll see each other's books. No app needed:",
  he: "בואו נשאיל ספרים אחד לשני ב-Shelf. לוחצים כאן ושולחים את ההודעה, ונוכל לראות אחד את הספרים של השני. בלי אפליקציה:",
  ar: "لنتبادل استعارة الكتب على Shelf. اضغط هنا وأرسل الرسالة، وسيرى كل منا كتب الآخر. بلا تطبيق:",
  es: "Prestémonos libros en Shelf. Toca aquí y pulsa enviar, y veremos los libros del otro. Sin instalar nada:",
  fr: "Prêtons-nous nos livres sur Shelf. Touchez ce lien et appuyez sur envoyer, et chacun verra les livres de l'autre. Sans application :",
  de: "Lass uns auf Shelf gegenseitig Bücher ausleihen. Tipp hier und sende die Nachricht, dann sehen wir die Bücher voneinander. Ganz ohne App:",
  hi: "चलिए Shelf पर एक-दूसरे की किताबें पढ़ें। यहाँ टैप करके संदेश भेजें, फिर हम एक-दूसरे की किताबें देख सकेंगे। किसी ऐप की ज़रूरत नहीं:",
  pt: "Vamos emprestar livros um ao outro no Shelf. Toque aqui e envie a mensagem, e veremos os livros um do outro. Sem precisar de app:",
  zh: "我们在 Shelf 上互相借书吧。点这里，再点发送，就能看到彼此的书。不需要下载应用：",
};
const GROUP = {
  en: "Let's lend each other books! Tap this and press send to join \"{name}\" on Shelf. No app needed. Members see each other's names and books:",
  he: "בואו נשאיל ספרים אחד לשני! לוחצים כאן ושולחים את ההודעה כדי להצטרף ל\"{name}\" ב-Shelf. בלי אפליקציה. חברי הקבוצה רואים את השמות והספרים של כולם:",
  ar: "لنُعِر بعضنا كتبًا! اضغط هنا وأرسل الرسالة للانضمام إلى \"{name}\" على Shelf. بلا تطبيق. يرى الأعضاء أسماء بعضهم وكتبهم:",
  es: "¡Prestémonos libros! Toca aquí y pulsa enviar para unirte a \"{name}\" en Shelf. Sin instalar nada. Los miembros ven los nombres y libros de todos:",
  fr: "Prêtons-nous des livres ! Touchez ce lien et appuyez sur envoyer pour rejoindre « {name} » sur Shelf. Sans application. Les membres voient les noms et les livres de chacun :",
  de: "Lasst uns gegenseitig Bücher verleihen! Tipp hier und sende die Nachricht, um bei „{name}“ auf Shelf mitzumachen. Ganz ohne App. Mitglieder sehen die Namen und Bücher der anderen:",
  hi: "चलिए एक-दूसरे को किताबें उधार दें! Shelf पर \"{name}\" में जुड़ने के लिए यहाँ टैप करके संदेश भेजें। किसी ऐप की ज़रूरत नहीं। सदस्य एक-दूसरे के नाम और किताबें देख सकते हैं:",
  pt: "Vamos emprestar livros uns aos outros! Toque aqui e envie a mensagem para entrar em \"{name}\" no Shelf. Sem precisar de app. Os membros veem os nomes e os livros de todos:",
  zh: "我们来互相借书吧！点这里，再点发送，就能加入 Shelf 上的“{name}”。不需要下载应用。成员可以看到彼此的名字和书：",
};

// The same for a group that isn't open yet (groupGoal.ts). Any member can send it.
const GROUP_GOAL = {
  en: "Help us open \"{name}\" on Shelf! Once {goal} friends join, we can all borrow each other's books. Tap this and press send to join. No app needed. Members see each other's names and books:",
  he: "עזרו לנו לפתוח את \"{name}\" ב-Shelf! אחרי ש-{goal} חברים מצטרפים, כולנו יכולים לשאול ספרים אחד מהשני. לוחצים כאן ושולחים את ההודעה כדי להצטרף. בלי אפליקציה. חברי הקבוצה רואים את השמות והספרים של כולם:",
  ar: "ساعدونا على فتح \"{name}\" على Shelf! عندما ينضم {goal} أصدقاء، يمكننا جميعًا استعارة الكتب من بعضنا. اضغط هنا وأرسل الرسالة للانضمام. بلا تطبيق. يرى الأعضاء أسماء بعضهم وكتبهم:",
  es: "¡Ayúdanos a abrir \"{name}\" en Shelf! Cuando se unan {goal} amigos, todos podremos prestarnos libros. Toca aquí y pulsa enviar para unirte. Sin instalar nada. Los miembros ven los nombres y libros de todos:",
  fr: "Aidez-nous à ouvrir « {name} » sur Shelf ! Dès que {goal} amis nous rejoignent, nous pourrons tous nous emprunter des livres. Touchez ce lien et appuyez sur envoyer pour participer. Sans application. Les membres voient les noms et les livres de chacun :",
  de: "Hilf uns, „{name}“ auf Shelf zu öffnen! Sobald {goal} Freunde dabei sind, können wir alle Bücher voneinander ausleihen. Tipp hier und sende die Nachricht, um mitzumachen. Ganz ohne App. Mitglieder sehen die Namen und Bücher der anderen:",
  hi: "Shelf पर \"{name}\" खोलने में हमारी मदद करें! {goal} दोस्तों के जुड़ते ही हम सब एक-दूसरे की किताबें उधार ले सकेंगे। जुड़ने के लिए यहाँ टैप करके संदेश भेजें। किसी ऐप की ज़रूरत नहीं। सदस्य एक-दूसरे के नाम और किताबें देख सकते हैं:",
  pt: "Ajude a gente a abrir \"{name}\" no Shelf! Quando {goal} amigos entrarem, todos vamos poder pegar livros emprestados uns dos outros. Toque aqui e envie a mensagem para entrar. Sem precisar de app. Os membros veem os nomes e os livros de todos:",
  zh: "帮我们一起开启 Shelf 上的“{name}”吧！有 {goal} 位朋友加入后，大家就能互相借书。点这里，再点发送，就能加入。不需要下载应用。成员可以看到彼此的名字和书：",
};

export const friendMessage = (code, locale = "en") => `📚 ${FRIEND[locale] || FRIEND.en}\n${joinLink(code)}`;

// For a friend whose Shelf account is an email address. The friend link would give their number a
// second, empty account, so they sign in to their own one and connect the number to it there.
const CONNECT = {
  en: "Connect your WhatsApp to your Shelf account. Tap this, sign in with the email you use on Shelf, and send the message it shows you:",
  he: "אפשר לחבר את הוואטסאפ לחשבון שלך ב-Shelf. לוחצים כאן, נכנסים עם האימייל של החשבון ושולחים את ההודעה שמופיעה:",
  ar: "يمكنك ربط واتساب بحسابك على Shelf. اضغط هنا، وسجّل الدخول بالبريد الإلكتروني الذي تستخدمه على Shelf، ثم أرسل الرسالة التي تظهر لك:",
  es: "Conecta tu WhatsApp a tu cuenta de Shelf. Toca aquí, entra con el correo que usas en Shelf y envía el mensaje que aparece:",
  fr: "Connecte ton WhatsApp à ton compte Shelf. Touche ce lien, connecte-toi avec l'e-mail que tu utilises sur Shelf et envoie le message affiché :",
  de: "Verbinde dein WhatsApp mit deinem Shelf-Konto. Tipp hier, melde dich mit der E-Mail-Adresse an, die du auf Shelf nutzt, und sende die angezeigte Nachricht:",
  hi: "अपना WhatsApp अपने Shelf खाते से जोड़ें। यहाँ टैप करें, Shelf वाले ईमेल से साइन इन करें और दिखाया गया संदेश भेजें:",
  pt: "Conecte seu WhatsApp à sua conta do Shelf. Toque aqui, entre com o e-mail que você usa no Shelf e envie a mensagem que aparecer:",
  zh: "把你的 WhatsApp 连接到你的 Shelf 账户。点这里，用你在 Shelf 上的邮箱登录，然后发送显示的消息：",
};
export const connectMessage = (locale = "en") =>
  `📚 ${CONNECT[locale] || CONNECT.en}\n${Deno.env.get("APP_URL") || "https://shelf.is"}/connect-whatsapp?again=1`;

// goal: how many friends it takes, for a group that isn't open yet.
export const groupMessage = (code, name, locale = "en", goal = 0) =>
  `📚 ${((goal ? GROUP_GOAL : GROUP)[locale] || (goal ? GROUP_GOAL : GROUP).en).replace("{name}", () => name).replace("{goal}", String(goal))}\n${joinLink(code)}`;

// left: how many new people it can still let in, null when there's no limit (inviteOnly.ts).
export async function friendInvite(entities, user, { reset = false } = {}) {
  const fresh = await entities.User.get(user.id);
  let code = fresh.dewey_code;
  if (!code || reset) {
    code = newCode();
    await entities.User.update(user.id, { dewey_code: code });
  }
  const locale = user.lang || user.locale;
  return { url: joinLink(code), message: friendMessage(code, locale), left: await invitesLeft(entities, user) };
}

// Every member can hand out the group's WhatsApp link and QR code, unless an admin turned that
// off (members_share). membership: the person's active one. The link itself may still be off.
export const canShareGroup = (group, membership) =>
  !!membership && (membership.role === "admin" || group.members_share !== false);

// The caller has already checked canShareGroup.
export async function groupInvite(entities, group, locale = "en") {
  let code = group.dewey_code;
  if (!code) {
    code = newCode();
    await entities.LendingGroup.update(group.id, { dewey_code: code });
  }
  return { url: joinLink(code), message: groupMessage(code, group.name, locale, isClosed(group) ? group.goal : 0) };
}

// People can edit their own row, so a code found twice was copied: trust neither.
async function findCode(entities, code) {
  const [users, groups] = await Promise.all([
    entities.User.filter({ dewey_code: code }, null, 2),
    entities.LendingGroup.filter({ dewey_code: code }, null, 2),
  ]);
  if (users.length + groups.length !== 1) return {};
  return { inviter: users[0], group: groups[0] };
}

const sameEmail = (a, b) => normEmail(a) === normEmail(b);

export async function connectionsOf(entities, email) {
  const all = await entities.Connection.list("-created_date", 5000);
  return all
    .filter((c) => sameEmail(c.requester_email, email) || sameEmail(c.recipient_email, email))
    .map((c) => {
      const mine = sameEmail(c.requester_email, email);
      return {
        id: c.id, status: c.status, requester_email: c.requester_email,
        email: mine ? c.recipient_email : c.requester_email,
        name: mine ? c.recipient_name : c.requester_name,
      };
    });
}

// -> { kind: 'invalid' | 'self' | 'removed' }
//  | { kind: 'no_invites', name }   while Shelf is invite-only: they stay on the waitlist
//  | { kind: 'friend', already, id, name, email, undo }
//  | { kind: 'ask_area', name }     only with askArea: say where you are first, then call again
//  | { kind: 'far', name }          too far apart to swap books, so they aren't connected
//  | { kind: 'group', already, id, name, members, undo, goal, opened }
//      goal: how far a group that isn't open yet is (groupGoal.ts), or null. opened: they were the last one it took
// Where they probably are, when their number is from somewhere else (guessZone).
async function keepZone(entities, user, near, options = {}) {
  const zone = guessZone(user, near, options);
  if (zone && zone !== user.zone_guess) await entities.User.update(user.id, { zone_guess: zone });
}
const failed = (e) => console.error("zone guess", e.message);

// The zone most of a group's members are in, going by those we're sure of.
async function groupZone(entities, members) {
  const emails = members.map((m) => normEmail(m.user_email));
  const zones = emails.length ? (await entities.User.filter({ email: { $in: emails } })).map(sureZone).filter(Boolean) : [];
  const count = (z) => zones.filter((x) => x === z).length;
  return zones.find((z) => count(z) * 2 > zones.length) || null;
}

// Whoever invited them hears that they came, but aren't near. Once per person.
async function tellTooFar(entities, user, inviter) {
  const name = publicName(user.full_name, "Someone");
  const message = `${name} joined Shelf with your invite link. They're too far away to swap books, so you're not connected.`;
  if ((await entities.Notification.filter({ recipient_email: inviter.email, type: "friend_too_far", message })).length) return;
  await entities.Notification.create({ recipient_email: inviter.email, type: "friend_too_far", title: "Your friend is on Shelf", message, read: false })
    .catch((e) => console.error("friend_too_far notification", e.message));
  await sendAlert({ asServiceRole: { entities } }, inviter.email, "invite_far", [name], { key: `invite_far:${inviter.id}:${user.id}` });
}

export async function joinByCode(entities, user, code, { askArea = false } = {}) {
  const { inviter, group } = await findCode(entities, code);

  if (inviter && !inviter.disabled) {
    if (sameEmail(inviter.email, user.email)) return { kind: "self" };
    const name = publicName(inviter.full_name || inviter.username, "your friend");
    const result = { kind: "friend", id: inviter.id, name, email: inviter.email };
    if (!(await letInByFriend(entities, user, inviter))) {
      // Kept, so they're connected when an admin lets them in (manageInvites).
      await entities.User.update(user.id, { invited_code: code });
      return { kind: "no_invites", name };
    }
    // Shelf is for people who can hand each other books (Shimon, December 2026).
    const { known, far } = await apart(entities, user.email, inviter.email);
    const existing = (await connectionsOf(entities, user.email)).find((c) => sameEmail(c.email, inviter.email));
    if (far) {
      if (existing?.status !== "accepted") await tellTooFar(entities, user, inviter);
      return { kind: "far", name };
    }
    if (existing?.status === "accepted") return { ...result, already: true };
    if (askArea && !known) return { kind: "ask_area", name };
    // via_link says whose link it was: they may not know the person who used it (howKnown in deposits.ts).
    // Not when they had asked this person to be friends themselves.
    const connection = existing
      ? await entities.Connection.update(existing.id, { status: "accepted", ...(sameEmail(existing.requester_email, user.email) && { via_link: "recipient" }) })
      : await entities.Connection.create({
        requester_email: inviter.email,
        requester_name: inviter.full_name,
        recipient_email: user.email,
        recipient_name: user.full_name,
        status: "accepted",
        via_link: "requester",
      });
    await entities.Notification.create({
      recipient_email: inviter.email,
      type: "friend_joined",
      title: "New friend on Shelf",
      message: `${publicName(user.full_name, "Someone")} used your invite link. You can now see each other's books.`,
      read: false,
    }).catch((e) => console.error("friend_joined notification", e.message));
    // Once per person, so undoing and joining again can't flood the inviter.
    await sendAlert({ asServiceRole: { entities } }, inviter.email, "invite_joined", [publicName(user.full_name, "Someone")],
      { key: `invite_joined:${inviter.id}:${user.id}` });
    await keepZone(entities, user, sureZone(inviter)).catch(failed);
    return { ...result, already: false, undo: { kind: "friend", id: connection.id, name } };
  }

  if (group && group.join_link_active) {
    const rows = await entities.GroupMembership.filter({ group_id: group.id });
    const mine = rows.find((m) => sameEmail(m.user_email, user.email));
    // An admin took them out: a link must not let them back in.
    if (mine?.status === "removed") return { kind: "removed", name: group.name };
    await letInByGroup(entities, user.email);
    const active = rows.filter((m) => m.status === "active").length;
    const result = { kind: "group", id: group.id, name: group.name };
    if (mine?.status === "active") return { ...result, already: true, members: active, goal: progress(group, active) };
    const membership = await upsertActiveMember({ asServiceRole: { entities } }, {
      group,
      email: user.email,
      name: publicName(user.full_name, "A member"),
      joinMethod: "whatsapp_link",
      invitedBy: group.owner_email,
    });
    await tellAdminsJoined(entities, { group, membership, name: user.full_name });
    await groupZone(entities, rows.filter((m) => m.status === "active"))
      .then((zone) => keepZone(entities, user, zone, { group: true })).catch(failed);
    const goal = isClosed(group) ? await goalOf(entities, group.id) : null;
    return { ...result, already: false, members: active + 1, goal, opened: isClosed(group) && !goal ? group.goal : 0, undo: { kind: "group", id: membership.id, name: group.name } };
  }

  return { kind: "invalid" };
}

// -> true, or false when they are the group's only admin.
export async function leaveGroup(entities, membership) {
  if (membership.role === "admin" && (await adminCount({ asServiceRole: { entities } }, membership.group_id)) <= 1) return false;
  // "left", not "removed": the link still works if they change their mind.
  await entities.GroupMembership.update(membership.id, { status: "left", role: "member", left_at: new Date().toISOString() });
  return true;
}

// The last group they left themselves within this long, for when it was a mistake.
// -> { membership, at, joinedSince: whether they joined another one after it } | null
export async function leftLately(entities, user, within, now = Date.now()) {
  const rows = await entities.GroupMembership.filter({ user_email: normEmail(user.email) });
  const when = (m) => new Date(m.left_at || m.updated_date || 0).getTime();
  const [membership] = rows.filter((m) => m.status === "left" && now - when(m) < within).sort((a, b) => when(b) - when(a));
  if (!membership) return null;
  const at = when(membership);
  return { membership, at, joinedSince: rows.some((m) => m.status === "active" && new Date(m.joined_at || 0).getTime() > at) };
}

// Back in the group they left, as a member. -> its name, or null when it's gone
export async function bringBack(entities, user, membership) {
  const group = await entities.LendingGroup.get(membership.group_id).catch(() => null);
  if (!group || membership.status !== "left") return null;
  await upsertActiveMember({ asServiceRole: { entities } }, {
    group, email: user.email, name: membership.user_name || publicName(user.full_name, "A member"),
    joinMethod: membership.join_method, invitedBy: membership.invited_by_email || null,
  });
  return group.name;
}

// Books this person could borrow now (so not from friends too far away), newest first but taking turns between owners, so
// one big shelf doesn't hide everyone else's.
// scope: { friend: email } | { group: { id, name } } | {} for all their friends and groups, and readers nearby
// -> { total, books: [{ book_id, title, author, cover, owner, source, group_name, group_id, status }], alone, closed }
// closed: their groups that aren't open yet, when there's nothing to borrow [{ name, goal, joined, left }]
export async function availableBooks(entities, user, scope = {}, { genres = false } = {}) {
  const found = new Map();
  const partners = await allPartners(entities);
  const own = withPartners(partners, [user.email]);
  const add = (books, extra) => {
    for (const b of books) {
      if (b.status !== "available" || found.has(b.id) || own.includes(normEmail(b.owner_email))) continue;
      found.set(b.id, {
        book_id: b.id, title: b.title, author: b.author || "", cover: b.cover_image || "", status: b.status,
        owner: publicName(b.owner_name, "A member"), owner_key: [normEmail(b.owner_email), partners.get(normEmail(b.owner_email)) || ""].sort().join(" "), at: b.created_date || "",
        ...(genres ? { subjects: b.subjects || [] } : {}), ...extra,
      });
    }
  };

  let people = 0;
  let closed = [];
  if (!scope.group) {
    const emails = scope.friend
      ? [scope.friend]
      : (await connectionsOf(entities, user.email)).filter((c) => c.status === "accepted").map((c) => c.email);
    people += emails.length;
    const both = [...new Set([...emails.filter(Boolean), ...withPartners(partners, emails)])].filter((e) => !own.includes(normEmail(e)));
    if (both.length) {
      const [books, users] = await Promise.all([
        entities.Book.filter({ owner_email: { $in: both }, status: "available" }),
        entities.User.filter({ email: { $in: both } }),
      ]);
      // Books don't hold their owner's name, so it comes from the profile.
      const nameOf = new Map(users.map((u) => [normEmail(u.email), publicName(u.full_name, "")]));
      const far = await farLibraries(entities, user.email, both);
      add(books.filter((b) => !far.has(b.library_id)).map((b) => ({ ...b, owner_name: shelfName(partners, (e) => nameOf.get(e), b.owner_email) || b.owner_name || "" })), { source: "friend" });
    }
  }
  if (!scope.friend) {
    const groups = scope.group
      ? [scope.group]
      : (await entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" }))
        .map((m) => ({ id: m.group_id, name: m.group_name }));
    people += groups.length;
    for (const g of groups) {
      add(await groupSharedBooks({ asServiceRole: { entities } }, g.id), { source: "group", group_id: g.id, group_name: g.name });
    }
    if (!scope.group) {
      const around = await booksAround(entities, user.email);
      people += around.length;
      for (const b of around) add([{ ...b, owner_name: b.ownerName }], { source: "nearby", near: true, ...(b.deposit && { deposit: b.deposit }) });
    }
    if (!found.size) closed = (await Promise.all(groups.map(async (g) => ({ name: g.name, ...await goalOf(entities, g.id) })))).filter((g) => g.goal);
  }

  const byOwner = new Map();
  for (const b of [...found.values()].sort((a, z) => String(z.at).localeCompare(String(a.at)))) {
    if (!byOwner.has(b.owner_key)) byOwner.set(b.owner_key, []);
    byOwner.get(b.owner_key).push(b);
  }
  const books = [];
  for (let i = 0; books.length < found.size; i++) {
    for (const list of byOwner.values()) if (list[i]) books.push(list[i]);
  }
  return { total: books.length, books: books.map(({ owner_key, at, ...b }) => b), alone: people === 0, closed };
}
