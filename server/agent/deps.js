// Real implementations of the conversation's dependencies, backed by Supabase and
// the existing Shelf functions (bulkLookupBooks, createBook).
import { createEntities } from '../../lib/entities.js';
import { admin, invokeFunction, setRegistry } from '../base44.js';
import { handlers } from '../registry.js';
import { identifyBooks } from './vision.js';

setRegistry(handlers);
const db = createEntities(admin);
const APP_URL = process.env.APP_URL || 'https://shelf.is';

// The digits that identify a phone number regardless of how it was typed: the last
// 9, which drops country codes and trunk zeros (Israel: 054-123-4567 and
// +972 54 123 4567; US: (555) 123-4567 and +1 555 123 4567).
export function phoneKey(raw) {
  const digits = String(raw || '').replace(/^whatsapp:/, '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

// Prototype: users type their number freely on the Profile page, so match on
// normalized digits. Fine for today's user count; promote to an indexed,
// E.164-normalized column before launch.
export async function findUserByPhone(raw) {
  const key = phoneKey(raw);
  if (key.length < 7) return null;
  const { data, error } = await admin.from('users').select('*').not('phone_number', 'is', null).limit(5000);
  if (error) throw error;
  const row = data.find((u) => phoneKey(u.phone_number) === key && !u.disabled);
  if (!row) return null;
  const { extra, ...rest } = row;
  return { ...(extra || {}), ...rest };
}

async function ensureLibrary(user) {
  const libs = await db.Library.filter({ owner_email: user.email }, 'created_date', 1);
  if (libs[0]) return libs[0];
  const name = user.full_name || user.username || user.email.split('@')[0];
  return db.Library.create({
    name: `${name}'s shelf`,
    slug: user.username || name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30),
    owner_email: user.email,
    owner_name: user.full_name,
    owner_username: user.username,
    is_public: false,
    visibility: 'friends',
    created_by: user.email,
  });
}

function toBookData(libraryId, b) {
  const data = {
    library_id: libraryId,
    title: b.title,
    author: b.author || undefined,
    description: b.description || undefined,
    cover_image: b.cover_image || undefined,
    published_year: b.published_year || undefined,
    publisher: b.publisher || undefined,
    pages: b.pages || undefined,
    language: b.language || undefined,
    subjects: b.subjects?.length ? b.subjects : undefined,
    edition: b.edition || undefined,
    binding: b.binding || undefined,
    isbn: b.isbn13 || b.isbn10 || undefined,
    status: 'available',
    qr_code_id: `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    added_via: 'agent_photo',
  };
  return data;
}

export const shelfDeps = {
  identify: (image) => identifyBooks(image),

  async lookup(queries, user) {
    const out = [];
    // bulkLookupBooks caps at 25 per call.
    for (let i = 0; i < queries.length; i += 25) {
      const { data } = await invokeFunction('bulkLookupBooks', { queries: queries.slice(i, i + 25) }, { actorEmail: user.email })
        .catch(() => ({ data: { results: [] } }));
      out.push(...(data?.results || []));
    }
    return queries.map((_, i) => out[i] || { found: false });
  },

  async addBooks(user, books) {
    const lib = await ensureLibrary(user);
    const added = [];
    const failed = [];
    for (const b of books) {
      try {
        const { data } = await invokeFunction('createBook', { bookData: toBookData(lib.id, b), allowDuplicate: true }, { actorEmail: user.email });
        if (data?.book) added.push(b); else failed.push(b);
      } catch (e) {
        console.error('agent addBooks', b.title, e.message);
        failed.push(b);
      }
    }
    return { added, failed };
  },

  async existingBooks(user) {
    const books = await db.Book.filter({ owner_email: user.email }, null, 5000);
    return books.map((b) => ({ title: b.title, author: b.author, isbn: b.isbn }));
  },

  async loadState(user) {
    const fresh = await db.User.get(user.id);
    return fresh?.agent_state || {};
  },

  async saveState(user, state) {
    await db.User.update(user.id, { agent_state: state });
  },

  signInLink: async (user) => (await import('./identity.js')).signInLink(user),

  shelfUrl: (user) => (user.username ? `${APP_URL}/shelf/${user.username}` : `${APP_URL}/dashboard`),
};
