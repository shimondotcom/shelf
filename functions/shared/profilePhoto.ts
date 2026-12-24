// A profile photo is a file the person uploaded to their own folder in the public "covers"
// bucket. Browsers can add files there but not delete them, so replacing or removing one
// goes through the server, which deletes the old file too.

// The file behind a photo URL, or null when it isn't in this person's own folder.
export function ownPhotoPath(url: string | null | undefined, user: any): string | null {
  const path = String(url || '').split('/storage/v1/object/public/covers/')[1];
  if (!path || !user.auth_user_id) return null;
  const [folder, owner, file, ...rest] = path.split('/');
  return folder === 'uploads' && owner === user.auth_user_id && /^[a-z0-9-]+\.[a-z0-9]+$/.test(file || '') && !rest.length ? path : null;
}

// Best effort: a leftover file shouldn't stop the photo from changing.
export async function deletePhotoFile(bucket: any, user: any) {
  const path = ownPhotoPath(user.avatar_url, user);
  if (!path) return;
  const { error } = await bucket.remove([path]);
  if (error) console.error('Could not delete the old profile photo:', error.message);
}

// Saves a newly uploaded photo, or removes the current one when url is null.
export async function setProfilePhoto(entities: any, bucket: any, user: any, url: string | null) {
  const path = url ? ownPhotoPath(url, user) : null;
  if (url && !path) return { error: 'Invalid photo', status: 400 };
  const avatar_url = path ? bucket.getPublicUrl(path).data.publicUrl : null;
  await entities.User.update(user.id, { avatar_url });
  if (ownPhotoPath(user.avatar_url, user) !== path) await deletePhotoFile(bucket, user);
  return { avatar_url };
}
