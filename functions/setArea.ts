import { createClientFromRequest } from '../server/client.js';
import { saveArea } from "./shared/area.ts";
import { homeShelf } from "./shared/homeShelf.ts";
import { userLang } from "./shared/emailLanguage.ts";

// Where the signed-in person's books are: a neighborhood or town (shared/area.ts).
// { place, library_id? } -> { area }. Without a library, their shelf at home. An empty place forgets it.
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { place, library_id } = await req.json();
    if (typeof place !== 'string') return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 400 });

    const db = api.asServiceRole.entities;
    const mine = await db.Library.filter({ owner_email: user.email }, 'created_date');
    if (!library_id && !mine.length && !place.trim()) return Response.json({ area: '' });
    const library = library_id ? mine.find((l) => l.id === library_id) : mine[0] || await homeShelf(db, user);
    if (!library) return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 404 });

    const { area, error } = await saveArea(db, user, library, { place: place.trim().slice(0, 200) }, userLang(user));
    if (error === 'too_many') return Response.json({ error: "That's a lot of changes for one day. Try again tomorrow." }, { status: 429 });
    if (error) return Response.json({ error: "We couldn't find that place. Try the neighborhood and the town." }, { status: 400 });
    return Response.json({ area });
  } catch (error) {
    console.error('setArea', error.message);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
