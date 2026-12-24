import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deletePhotoFile, setProfilePhoto } from '../server/shared/profilePhoto.js';

const BASE = 'https://example.supabase.co/storage/v1/object/public/covers/';
const world = (avatar_url = null) => {
  const user = { id: 'u1', auth_user_id: 'auth-1', avatar_url };
  const saved = [], removed = [];
  return {
    user, saved, removed,
    entities: { User: { update: async (id, d) => { saved.push([id, d]); } } },
    bucket: {
      getPublicUrl: (path) => ({ data: { publicUrl: BASE + path } }),
      remove: async (paths) => { removed.push(...paths); return { error: null }; },
    },
  };
};
const set = (w, url) => setProfilePhoto(w.entities, w.bucket, w.user, url);

test('a new photo replaces the old one and deletes its file', async () => {
  const w = world(`${BASE}uploads/auth-1/old.jpg`);
  // Browsers upload through the custom domain
  const result = await set(w, 'https://auth.shelf.is/storage/v1/object/public/covers/uploads/auth-1/new.jpg');
  assert.deepEqual(result, { avatar_url: `${BASE}uploads/auth-1/new.jpg` });
  assert.deepEqual(w.saved, [['u1', result]]);
  assert.deepEqual(w.removed, ['uploads/auth-1/old.jpg']);
});

test('removing the photo clears it and deletes the file', async () => {
  const w = world(`${BASE}uploads/auth-1/old.jpg`);
  assert.deepEqual(await set(w, null), { avatar_url: null });
  assert.deepEqual(w.removed, ['uploads/auth-1/old.jpg']);
});

test('saving the same photo again keeps its file', async () => {
  const w = world(`${BASE}uploads/auth-1/same.jpg`);
  await set(w, `${BASE}uploads/auth-1/same.jpg`);
  assert.deepEqual(w.removed, []);
});

test("only a file in your own folder can be your photo", async () => {
  for (const url of ['https://evil.example/track.gif', `${BASE}uploads/auth-2/x.jpg`, `${BASE}uploads/auth-1/../auth-2/x.jpg`, `${BASE}agent/u1/x.jpg`]) {
    const w = world();
    assert.equal((await set(w, url)).status, 400, url);
    assert.deepEqual(w.saved, []);
  }
});

test("a stored address outside your folder never deletes someone else's file", async () => {
  const w = world(`${BASE}uploads/auth-2/theirs.jpg`);
  await deletePhotoFile(w.bucket, w.user);
  assert.deepEqual(w.removed, []);
});
