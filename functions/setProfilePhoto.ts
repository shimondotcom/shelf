import { admin, createClientFromRequest } from '../server/client.js';
import { setProfilePhoto } from "./shared/profilePhoto.ts";

// Sets the caller's profile photo to a file they uploaded, or removes it (file_url: null).
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { file_url } = await req.json();
    const { status, ...result } = await setProfilePhoto(api.asServiceRole.entities, admin.storage.from('covers'), user, file_url || null);
    return Response.json(result, { status: status || 200 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
