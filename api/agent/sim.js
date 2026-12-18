// POST /api/agent/sim — drive the texting agent from the browser (/agent-sim) without
// a phone number. Admins only; acts as the signed-in user and writes to their shelf.
// Body: { text?, image?: { data: base64, mediaType }, image_path?: path in the covers bucket,
//         audio?: { data: base64, mediaType }, reset? }
import { createClientFromRequest } from '../../server/base44.js';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';
import { admin } from '../../server/base44.js';

export const maxDuration = 120;

export async function POST(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only for now' }, { status: 403 });

  const { text = '', image, image_path, audio, reset } = await request.json();
  try {
    if (reset) {
      await shelfDeps.saveState(user, {});
      return Response.json({ replies: ['(Cleared the pending list.)'] });
    }
    const images = image?.data ? [{ data: image.data, mediaType: image.mediaType || 'image/jpeg' }] : [];
    // Full-resolution photos are too big for a request body, so the page uploads them
    // first. Read it, then delete it: it's someone's living room, not a cover.
    if (image_path && image_path.startsWith(`uploads/${user.auth_user_id}/`)) {
      const { data, error } = await admin.storage.from('covers').download(image_path);
      if (error) throw error;
      images.push({ data: new Uint8Array(await data.arrayBuffer()), mediaType: data.type });
      await admin.storage.from('covers').remove([image_path]).catch(() => {});
    }
    const { replies } = await handleMessage({ user, text, images, audio: audio?.data ? audio : null }, shelfDeps);
    return Response.json({ replies });
  } catch (e) {
    console.error('agent sim', e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
