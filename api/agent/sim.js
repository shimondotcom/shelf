// POST /api/agent/sim — drive the texting agent from the browser (/agent-sim) without
// a phone number. Admins only; acts as that admin and writes to their own shelf.
// Body: { text?, image?: { data: base64, mediaType }, image_path?: path in the covers bucket,
//         audio?: { data: base64, mediaType }, quote?: { text, mine }, reset? }
import { createClientFromRequest } from '../../server/client.js';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { admin } from '../../server/client.js';
import { createEntities } from '../../lib/entities.js';

export const maxDuration = 120;
const db = createEntities(admin);

// Testing Dewey here still adds real books to the tester's shelf, but doesn't announce
// them to their friends in the weekly digest.
// The conversation is its own (`sim_state`): what's said here must not change the language
// or the open question of the tester's real WhatsApp chat, nor count as something to learn from.
const loadState = async (user) => (await db.User.get(user.id))?.sim_state || {};
const saveState = (user, state) => db.User.update(user.id, { sim_state: state });
const simDeps = { ...shelfDeps, loadState, saveState, record: null, forgetChats: async () => {}, // their real chats stay
  addBooks: (user, books) => shelfDeps.addBooks(user, books, { notifyFriends: false }) };

// The conversation, kept so a refresh doesn't lose it (text and our pictures; their
// photo itself is deleted after reading, so it shows as "📷 Photo").
const LOG_MAX = 60;
async function appendLog(user, entries) {
  const state = (await loadState(user)) || {};
  const log = [...(state.sim_log || []), ...entries.map((e) => ({ ...e, at: new Date().toISOString() }))].slice(-LOG_MAX);
  await saveState(user, { ...state, sim_log: log });
}

export async function GET(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
  const state = (await loadState(user)) || {};
  return Response.json({ log: state.sim_log || [] });
}

export async function POST(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });

  const { text = '', image, image_path, audio, reset, payload = '', quote = null } = await request.json();
  try {
    if (reset) {
      await saveState(user, {}); // and the conversation log
      return Response.json({ replies: ['(Cleared the pending list.)'] });
    }
    const images = image?.data ? [{ data: image.data, mediaType: image.mediaType || 'image/jpeg' }] : [];
    // Full-resolution photos are too big for a request body, so the page uploads them
    // first. Read it, then delete it: it's someone's living room, not a cover.
    if (image_path && image_path.startsWith(`uploads/${user.auth_user_id}/`) && !image_path.includes('..')) {
      const { data, error } = await admin.storage.from('covers').download(image_path);
      if (error) throw error;
      images.push({ data: new Uint8Array(await data.arrayBuffer()), mediaType: data.type });
      await admin.storage.from('covers').remove([image_path]).catch(() => {});
    }
    await appendLog(user, [{ from: 'me', text: [images.length ? '📷 Photo' : '', audio?.data ? '🎤 Voice note' : '', text].filter(Boolean).join('\n') }]);
    const { replies } = await handleMessage({ user, text, images, audio: audio?.data ? audio : null, payload: typeof payload === 'string' ? payload.slice(0, 40) : '', quote: typeof quote?.text === 'string' ? { text: quote.text.slice(0, 2000), mine: !!quote.mine } : null }, simDeps);
    await appendLog(user, replies.map((r) => (typeof r === 'string' ? { from: 'agent', text: r } : { from: 'agent', text: r.text, image: r.image, buttons: r.buttons })));
    return Response.json({ replies });
  } catch (e) {
    console.error('agent sim', e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
