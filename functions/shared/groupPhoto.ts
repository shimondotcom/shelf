import { ownPhotoPath } from "./profilePhoto.ts";

// A group's photo is kept in the group's own folder of the public "covers" bucket, not the
// uploader's: any admin can replace it, and it stays when the person who added it leaves.

const FILE = /^[a-z0-9-]+\.[a-z0-9]+$/;

// The file behind the group's photo, or null when it isn't in the group's folder.
export function groupPhotoPath(group: any): string | null {
  const path = String(group.photo_url || '').split('/storage/v1/object/public/covers/')[1];
  const [folder, id, file, ...rest] = (path || '').split('/');
  return folder === 'groups' && id === group.id && FILE.test(file || '') && !rest.length ? path : null;
}

// Moves a photo the admin just uploaded to their own folder into the group's, and returns
// its address. Null when the file isn't theirs.
export async function takeGroupPhoto(bucket: any, user: any, group: any, url: string): Promise<string | null> {
  const from = ownPhotoPath(url, user);
  // Moving the admin's own profile photo would leave their profile without one.
  if (!from || from === ownPhotoPath(user.avatar_url, user)) return null;
  const to = `groups/${group.id}/${from.split('/').pop()}`;
  const { error } = await bucket.move(from, to);
  if (error) throw new Error(error.message);
  return bucket.getPublicUrl(to).data.publicUrl;
}

// Best effort: a leftover file shouldn't stop the photo from changing.
export async function deleteGroupPhoto(bucket: any, group: any) {
  const path = groupPhotoPath(group);
  if (!path) return;
  const { error } = await bucket.remove([path]);
  if (error) console.error('Could not delete the old group photo:', error.message);
}
