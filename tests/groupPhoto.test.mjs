import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';
process.env.SUPABASE_ANON_KEY ||= 'test';
const { deleteGroupPhoto, takeGroupPhoto } = await import('../server/shared/groupPhoto.js');
const { render } = await import('../api/join/[code].js');

const BASE = 'https://example.supabase.co/storage/v1/object/public/covers/';
const user = { auth_user_id: 'auth-1', avatar_url: `${BASE}uploads/auth-1/me.jpg` };
const world = () => {
  const moved = [], removed = [];
  return {
    moved, removed,
    bucket: {
      move: async (from, to) => { moved.push([from, to]); return { error: null }; },
      remove: async (paths) => { removed.push(...paths); return { error: null }; },
      getPublicUrl: (path) => ({ data: { publicUrl: BASE + path } }),
    },
  };
};

test("an uploaded photo moves to the group's folder", async () => {
  const w = world();
  const url = await takeGroupPhoto(w.bucket, user, { id: 'g1' }, 'https://auth.shelf.is/storage/v1/object/public/covers/uploads/auth-1/new.jpg');
  assert.equal(url, `${BASE}groups/g1/new.jpg`);
  assert.deepEqual(w.moved, [['uploads/auth-1/new.jpg', 'groups/g1/new.jpg']]);
});

test("only the admin's own upload can become the photo, and not their profile photo", async () => {
  for (const path of ['uploads/auth-2/x.jpg', 'groups/g2/x.jpg', 'uploads/auth-1/../auth-2/x.jpg', 'uploads/auth-1/me.jpg']) {
    const w = world();
    assert.equal(await takeGroupPhoto(w.bucket, user, { id: 'g1' }, BASE + path), null, path);
    assert.deepEqual(w.moved, []);
  }
  assert.equal(await takeGroupPhoto(world().bucket, user, { id: 'g1' }, 'https://evil.example/x.gif'), null);
});

test("the old photo's file is deleted, but never a file outside the group's folder", async () => {
  const w = world();
  await deleteGroupPhoto(w.bucket, { id: 'g1', photo_url: `${BASE}groups/g1/old.jpg` });
  await deleteGroupPhoto(w.bucket, { id: 'g1', photo_url: `${BASE}groups/g2/theirs.jpg` });
  await deleteGroupPhoto(w.bucket, { id: 'g1', photo_url: `${BASE}uploads/auth-1/me.jpg` });
  await deleteGroupPhoto(w.bucket, { id: 'g1' });
  assert.deepEqual(w.removed, ['groups/g1/old.jpg']);
});

test("the WhatsApp invite link's preview shows the group's photo", () => {
  const page = { locale: 'en', from: '', group: 'Book club', chatUrl: 'https://wa.me/1' };
  assert.match(render({ ...page, photo: `${BASE}groups/g1/a.jpg` }), /og:image" content="[^"]*groups\/g1\/a\.jpg"/);
  assert.match(render({ ...page, photo: null }), /og:image" content="[^"]*\/preview\.png"/);
});
