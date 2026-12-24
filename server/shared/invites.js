import { adminCount, groupSharedBooks, normEmail, publicName, upsertActiveMember } from "./groups.js";
import { sendAlert } from "./whatsappAlerts.js";
const DEWEY_NUMBER = () => (Deno.env.get("DEWEY_WHATSAPP_NUMBER") || "16206478408").replace(/\D/g, "");
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const CODE_LENGTH = 8;
function newCode() {
  const alphabet = LETTERS + DIGITS;
  for (; ; ) {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH * 4));
    const code = [...bytes].filter((b) => b < 256 - 256 % alphabet.length).slice(0, CODE_LENGTH).map((b) => alphabet[b % alphabet.length]).join("");
    if (code.length === CODE_LENGTH && /\d/.test(code)) return code;
  }
}
const JOIN_WORDS = {
  en: "Join",
  he: "\u05D4\u05E6\u05D8\u05E8\u05E4\u05D5\u05EA",
  ar: "\u0627\u0646\u0636\u0645\u0627\u0645",
  es: "Unirme",
  fr: "Rejoindre",
  hi: "\u091C\u0941\u0921\u093C\u0947\u0902",
  pt: "Entrar",
  zh: "\u52A0\u5165"
};
const JOIN = new RegExp(`^(?:(?:hi|hey|hello|hola|bonjour|oi|\u05D4\u05D9\u05D9|\u05D4\u05D9|\u05E9\u05DC\u05D5\u05DD|\u0645\u0631\u062D\u0628\u0627|\u0928\u092E\u0938\u094D\u0924\u0947|\u4F60\u597D)?[\\s,!]*(?:dewey|\u05D3\u05D9\u05D5\u05D0\u05D9|\u062F\u064A\u0648\u064A|\u0921\u094D\u092F\u0942\u0908)?[\\s,!]*)?(?:${Object.values(JOIN_WORDS).join("|")})[\\s:]+([a-z0-9]{8})(?![a-z0-9])`.normalize("NFC"), "i");
function readJoinCode(text) {
  const m = String(text || "").normalize("NFC").trim().match(JOIN);
  return m && /\d/.test(m[1]) ? m[1].toUpperCase() : null;
}
const joinLink = (code, locale = "en") => `https://wa.me/${DEWEY_NUMBER()}?text=${encodeURIComponent(`${JOIN_WORDS[locale] || JOIN_WORDS.en} ${code}`)}`;
const FRIEND = {
  en: "Let's borrow each other's books on Shelf. Tap this and press send, and we'll see each other's books. No app needed:",
  he: "\u05D1\u05D5\u05D0\u05D5 \u05E0\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DC\u05E9\u05E0\u05D9 \u05D1-Shelf. \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4, \u05D5\u05E0\u05D5\u05DB\u05DC \u05DC\u05E8\u05D0\u05D5\u05EA \u05D0\u05D7\u05D3 \u05D0\u05EA \u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05D4\u05E9\u05E0\u05D9. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4:",
  ar: "\u0644\u0646\u062A\u0628\u0627\u062F\u0644 \u0627\u0633\u062A\u0639\u0627\u0631\u0629 \u0627\u0644\u0643\u062A\u0628 \u0639\u0644\u0649 Shelf. \u0627\u0636\u063A\u0637 \u0647\u0646\u0627 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629\u060C \u0648\u0633\u064A\u0631\u0649 \u0643\u0644 \u0645\u0646\u0627 \u0643\u062A\u0628 \u0627\u0644\u0622\u062E\u0631. \u0628\u0644\u0627 \u062A\u0637\u0628\u064A\u0642:",
  es: "Prest\xE9monos libros en Shelf. Toca aqu\xED y pulsa enviar, y veremos los libros del otro. Sin instalar nada:",
  fr: "Pr\xEAtons-nous nos livres sur Shelf. Touchez ce lien et appuyez sur envoyer, et chacun verra les livres de l'autre. Sans application :",
  hi: "\u091A\u0932\u093F\u090F Shelf \u092A\u0930 \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u092A\u0922\u093C\u0947\u0902\u0964 \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0915\u0947 \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902, \u092B\u093F\u0930 \u0939\u092E \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0940 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0947\u0902\u0917\u0947\u0964 \u0915\u093F\u0938\u0940 \u0910\u092A \u0915\u0940 \u091C\u093C\u0930\u0942\u0930\u0924 \u0928\u0939\u0940\u0902:",
  pt: "Vamos emprestar livros um ao outro no Shelf. Toque aqui e envie a mensagem, e veremos os livros um do outro. Sem precisar de app:",
  zh: "\u6211\u4EEC\u5728 Shelf \u4E0A\u4E92\u76F8\u501F\u4E66\u5427\u3002\u70B9\u8FD9\u91CC\uFF0C\u518D\u70B9\u53D1\u9001\uFF0C\u5C31\u80FD\u770B\u5230\u5F7C\u6B64\u7684\u4E66\u3002\u4E0D\u9700\u8981\u4E0B\u8F7D\u5E94\u7528\uFF1A"
};
const GROUP = {
  en: `Let's lend each other books! Tap this and press send to join "{name}" on Shelf. No app needed. Members see each other's names and books:`,
  he: '\u05D1\u05D5\u05D0\u05D5 \u05E0\u05E9\u05D0\u05D9\u05DC \u05E1\u05E4\u05E8\u05D9\u05DD \u05D0\u05D7\u05D3 \u05DC\u05E9\u05E0\u05D9! \u05DC\u05D5\u05D7\u05E6\u05D9\u05DD \u05DB\u05D0\u05DF \u05D5\u05E9\u05D5\u05DC\u05D7\u05D9\u05DD \u05D0\u05EA \u05D4\u05D4\u05D5\u05D3\u05E2\u05D4 \u05DB\u05D3\u05D9 \u05DC\u05D4\u05E6\u05D8\u05E8\u05E3 \u05DC"{name}" \u05D1-Shelf. \u05D1\u05DC\u05D9 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4. \u05D7\u05D1\u05E8\u05D9 \u05D4\u05E7\u05D1\u05D5\u05E6\u05D4 \u05E8\u05D5\u05D0\u05D9\u05DD \u05D0\u05EA \u05D4\u05E9\u05DE\u05D5\u05EA \u05D5\u05D4\u05E1\u05E4\u05E8\u05D9\u05DD \u05E9\u05DC \u05DB\u05D5\u05DC\u05DD:',
  ar: '\u0644\u0646\u064F\u0639\u0650\u0631 \u0628\u0639\u0636\u0646\u0627 \u0643\u062A\u0628\u064B\u0627! \u0627\u0636\u063A\u0637 \u0647\u0646\u0627 \u0648\u0623\u0631\u0633\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0644\u0627\u0646\u0636\u0645\u0627\u0645 \u0625\u0644\u0649 "{name}" \u0639\u0644\u0649 Shelf. \u0628\u0644\u0627 \u062A\u0637\u0628\u064A\u0642. \u064A\u0631\u0649 \u0627\u0644\u0623\u0639\u0636\u0627\u0621 \u0623\u0633\u0645\u0627\u0621 \u0628\u0639\u0636\u0647\u0645 \u0648\u0643\u062A\u0628\u0647\u0645:',
  es: '\xA1Prest\xE9monos libros! Toca aqu\xED y pulsa enviar para unirte a "{name}" en Shelf. Sin instalar nada. Los miembros ven los nombres y libros de todos:',
  fr: "Pr\xEAtons-nous des livres ! Touchez ce lien et appuyez sur envoyer pour rejoindre \xAB {name} \xBB sur Shelf. Sans application. Les membres voient les noms et les livres de chacun :",
  hi: '\u091A\u0932\u093F\u090F \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u094B \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0909\u0927\u093E\u0930 \u0926\u0947\u0902! Shelf \u092A\u0930 "{name}" \u092E\u0947\u0902 \u091C\u0941\u0921\u093C\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u092F\u0939\u093E\u0901 \u091F\u0948\u092A \u0915\u0930\u0915\u0947 \u0938\u0902\u0926\u0947\u0936 \u092D\u0947\u091C\u0947\u0902\u0964 \u0915\u093F\u0938\u0940 \u0910\u092A \u0915\u0940 \u091C\u093C\u0930\u0942\u0930\u0924 \u0928\u0939\u0940\u0902\u0964 \u0938\u0926\u0938\u094D\u092F \u090F\u0915-\u0926\u0942\u0938\u0930\u0947 \u0915\u0947 \u0928\u093E\u092E \u0914\u0930 \u0915\u093F\u0924\u093E\u092C\u0947\u0902 \u0926\u0947\u0916 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902:',
  pt: 'Vamos emprestar livros uns aos outros! Toque aqui e envie a mensagem para entrar em "{name}" no Shelf. Sem precisar de app. Os membros veem os nomes e os livros de todos:',
  zh: "\u6211\u4EEC\u6765\u4E92\u76F8\u501F\u4E66\u5427\uFF01\u70B9\u8FD9\u91CC\uFF0C\u518D\u70B9\u53D1\u9001\uFF0C\u5C31\u80FD\u52A0\u5165 Shelf \u4E0A\u7684\u201C{name}\u201D\u3002\u4E0D\u9700\u8981\u4E0B\u8F7D\u5E94\u7528\u3002\u6210\u5458\u53EF\u4EE5\u770B\u5230\u5F7C\u6B64\u7684\u540D\u5B57\u548C\u4E66\uFF1A"
};
const friendMessage = (code, locale = "en") => `\u{1F4DA} ${FRIEND[locale] || FRIEND.en}
${joinLink(code, locale)}`;
const groupMessage = (code, name, locale = "en") => `\u{1F4DA} ${(GROUP[locale] || GROUP.en).replace("{name}", () => name)}
${joinLink(code, locale)}`;
async function friendInvite(entities, user, { reset = false } = {}) {
  const fresh = await entities.User.get(user.id);
  let code = fresh.dewey_code;
  if (!code || reset) {
    code = newCode();
    await entities.User.update(user.id, { dewey_code: code });
  }
  const locale = user.lang || user.locale;
  return { url: joinLink(code, locale), message: friendMessage(code, locale) };
}
async function groupInvite(entities, group, locale = "en") {
  let code = group.dewey_code;
  if (!code) {
    code = newCode();
    await entities.LendingGroup.update(group.id, { dewey_code: code });
  }
  return { url: joinLink(code, locale), message: groupMessage(code, group.name, locale) };
}
async function findCode(entities, code) {
  const [users, groups] = await Promise.all([
    entities.User.filter({ dewey_code: code }, null, 2),
    entities.LendingGroup.filter({ dewey_code: code }, null, 2)
  ]);
  if (users.length + groups.length !== 1) return {};
  return { inviter: users[0], group: groups[0] };
}
const sameEmail = (a, b) => normEmail(a) === normEmail(b);
async function connectionsOf(entities, email) {
  const all = await entities.Connection.list("-created_date", 5e3);
  return all.filter((c) => sameEmail(c.requester_email, email) || sameEmail(c.recipient_email, email)).map((c) => {
    const mine = sameEmail(c.requester_email, email);
    return {
      id: c.id,
      status: c.status,
      email: mine ? c.recipient_email : c.requester_email,
      name: mine ? c.recipient_name : c.requester_name
    };
  });
}
async function joinByCode(entities, user, code) {
  const { inviter, group } = await findCode(entities, code);
  if (inviter && !inviter.disabled) {
    if (sameEmail(inviter.email, user.email)) return { kind: "self" };
    const name = publicName(inviter.full_name || inviter.username, "your friend");
    const result = { kind: "friend", name, email: inviter.email };
    const existing = (await connectionsOf(entities, user.email)).find((c) => sameEmail(c.email, inviter.email));
    if (existing?.status === "accepted") return { ...result, already: true };
    const connection = existing ? await entities.Connection.update(existing.id, { status: "accepted" }) : await entities.Connection.create({
      requester_email: inviter.email,
      requester_name: inviter.full_name,
      recipient_email: user.email,
      recipient_name: user.full_name,
      status: "accepted"
    });
    await entities.Notification.create({
      recipient_email: inviter.email,
      type: "friend_joined",
      title: "New friend on Shelf",
      message: `${publicName(user.full_name, "Someone")} used your invite link. You can now see each other's books.`,
      read: false
    }).catch((e) => console.error("friend_joined notification", e.message));
    await sendAlert(
      { asServiceRole: { entities } },
      inviter.email,
      "invite_joined",
      [publicName(user.full_name, "Someone")],
      { key: `invite_joined:${inviter.id}:${user.id}` }
    );
    return { ...result, already: false, undo: { kind: "friend", id: connection.id, name } };
  }
  if (group && group.join_link_active) {
    const rows = await entities.GroupMembership.filter({ group_id: group.id });
    const mine = rows.find((m) => sameEmail(m.user_email, user.email));
    if (mine?.status === "removed") return { kind: "removed", name: group.name };
    const active = rows.filter((m) => m.status === "active").length;
    const result = { kind: "group", id: group.id, name: group.name };
    if (mine?.status === "active") return { ...result, already: true, members: active };
    const membership = await upsertActiveMember({ asServiceRole: { entities } }, {
      group,
      email: user.email,
      name: publicName(user.full_name, "A member"),
      joinMethod: "whatsapp_link",
      invitedBy: group.owner_email
    });
    await entities.Notification.create({
      recipient_email: group.owner_email,
      type: "group_joined",
      title: "New group member",
      message: `${publicName(user.full_name, "Someone")} joined "${group.name}" with the WhatsApp link.`,
      read: false
    }).catch((e) => console.error("group_joined notification", e.message));
    return { ...result, already: false, members: active + 1, undo: { kind: "group", id: membership.id, name: group.name } };
  }
  return { kind: "invalid" };
}
async function leaveGroup(entities, membership) {
  if (membership.role === "admin" && await adminCount({ asServiceRole: { entities } }, membership.group_id) <= 1) return false;
  await entities.GroupMembership.update(membership.id, { status: "left", role: "member" });
  return true;
}
async function availableBooks(entities, user, scope = {}) {
  const found = /* @__PURE__ */ new Map();
  const add = (books2, extra) => {
    for (const b of books2) {
      if (b.status !== "available" || found.has(b.id) || sameEmail(b.owner_email, user.email)) continue;
      found.set(b.id, {
        book_id: b.id,
        title: b.title,
        author: b.author || "",
        status: b.status,
        owner: publicName(b.owner_name, "A member"),
        owner_key: normEmail(b.owner_email),
        at: b.created_date || "",
        ...extra
      });
    }
  };
  let people = 0;
  if (!scope.group) {
    const emails = scope.friend ? [scope.friend] : (await connectionsOf(entities, user.email)).filter((c) => c.status === "accepted").map((c) => c.email);
    people += emails.length;
    const both = [...new Set(emails.filter(Boolean).flatMap((e) => [e, normEmail(e)]))];
    if (both.length) add(await entities.Book.filter({ owner_email: { $in: both }, status: "available" }), { source: "friend" });
  }
  if (!scope.friend) {
    const groups = scope.group ? [scope.group] : (await entities.GroupMembership.filter({ user_email: normEmail(user.email), status: "active" })).map((m) => ({ id: m.group_id, name: m.group_name }));
    people += groups.length;
    for (const g of groups) {
      add(await groupSharedBooks({ asServiceRole: { entities } }, g.id), { source: "group", group_id: g.id, group_name: g.name });
    }
  }
  const byOwner = /* @__PURE__ */ new Map();
  for (const b of [...found.values()].sort((a, z) => String(z.at).localeCompare(String(a.at)))) {
    if (!byOwner.has(b.owner_key)) byOwner.set(b.owner_key, []);
    byOwner.get(b.owner_key).push(b);
  }
  const books = [];
  for (let i = 0; books.length < found.size; i++) {
    for (const list of byOwner.values()) if (list[i]) books.push(list[i]);
  }
  return { total: books.length, books: books.map(({ owner_key, at, ...b }) => b), alone: people === 0 };
}
export {
  JOIN_WORDS,
  availableBooks,
  connectionsOf,
  friendInvite,
  friendMessage,
  groupInvite,
  groupMessage,
  joinByCode,
  joinLink,
  leaveGroup,
  newCode,
  readJoinCode
};
