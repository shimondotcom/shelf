// POST /api/agent/sim — drive the texting agent from the browser (/agent-sim) without
// a phone number. Admins only; acts as the signed-in user and writes to their shelf.
// Body: { text?: string, image?: { data: base64, mediaType } }
import { createClientFromRequest } from '../../server/base44.js';
import { handleMessage } from '../../server/agent/conversation.js';
import { shelfDeps } from '../../server/agent/deps.js';

export const maxDuration = 120;

export async function POST(request) {
  const user = await createClientFromRequest(request).auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') return Response.json({ error: 'Admins only for now' }, { status: 403 });

  const { text = '', image, reset } = await request.json();
  try {
    if (reset) {
      await shelfDeps.saveState(user, {});
      return Response.json({ replies: ['(Cleared the pending list.)'] });
    }
    const images = image?.data ? [{ data: image.data, mediaType: image.mediaType || 'image/jpeg' }] : [];
    const { replies } = await handleMessage({ user, text, images }, shelfDeps);
    return Response.json({ replies });
  } catch (e) {
    console.error('agent sim', e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
