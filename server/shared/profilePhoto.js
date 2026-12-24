function ownPhotoPath(url, user) {
  const path = String(url || "").split("/storage/v1/object/public/covers/")[1];
  if (!path || !user.auth_user_id) return null;
  const [folder, owner, file, ...rest] = path.split("/");
  return folder === "uploads" && owner === user.auth_user_id && /^[a-z0-9-]+\.[a-z0-9]+$/.test(file || "") && !rest.length ? path : null;
}
async function deletePhotoFile(bucket, user) {
  const path = ownPhotoPath(user.avatar_url, user);
  if (!path) return;
  const { error } = await bucket.remove([path]);
  if (error) console.error("Could not delete the old profile photo:", error.message);
}
async function setProfilePhoto(entities, bucket, user, url) {
  const path = url ? ownPhotoPath(url, user) : null;
  if (url && !path) return { error: "Invalid photo", status: 400 };
  const avatar_url = path ? bucket.getPublicUrl(path).data.publicUrl : null;
  await entities.User.update(user.id, { avatar_url });
  if (ownPhotoPath(user.avatar_url, user) !== path) await deletePhotoFile(bucket, user);
  return { avatar_url };
}
export {
  deletePhotoFile,
  ownPhotoPath,
  setProfilePhoto
};
