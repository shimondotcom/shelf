// Real implementations of what reading.js needs, through the functions the website uses.
import { invokeFunction } from '../client.js';

export const readingDeps = {
  reading: async (user) => (await invokeFunction('getMyReading', {}, { actorEmail: user.email })).data,
  saveReading: async (user, ask) => (await invokeFunction('updateReading', ask, { actorEmail: user.email })).data,

  // How long a book is that isn't on their shelf.
  async findEdition(user, { title, author }) {
    const { data } = await invokeFunction('bulkLookupBooks', { queries: [{ title, author }] }, { actorEmail: user.email });
    const b = data?.results?.[0];
    return b?.found ? { title: b.title, author: b.author || author, pages: b.pages, cover_image: b.cover_image } : null;
  },
};
