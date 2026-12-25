// Real implementations of what reading.js needs, through the functions the website uses.
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction } from '../client.js';

const db = createEntities(admin);

export const readingDeps = {
  reading: async (user) => (await invokeFunction('getMyReading', {}, { actorEmail: user.email })).data,
  saveReading: async (user, ask) => (await invokeFunction('updateReading', ask, { actorEmail: user.email })).data,

  // The reading reminder: { at, zone, daily, last }, or null to stop it. 'stopped' when they turned off
  // everything Dewey sends first, so a reminder couldn't reach them.
  nudge: async (user) => (await db.User.get(user.id)).reading_nudge || null,
  async setNudge(user, nudge) {
    const [contact] = nudge ? await db.WhatsappContact.filter({ user_email: user.email }, '-last_inbound_at', 1) : [];
    if (contact?.stopped_at) return 'stopped';
    await db.User.update(user.id, { reading_nudge: nudge });
    return 'ok';
  },

  // How long a book is that isn't on their shelf.
  async findEdition(user, { title, author }) {
    const { data } = await invokeFunction('bulkLookupBooks', { queries: [{ title, author }] }, { actorEmail: user.email });
    const b = data?.results?.[0];
    return b?.found ? { title: b.title, author: b.author || author, pages: b.pages, cover_image: b.cover_image } : null;
  },
};
