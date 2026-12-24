import { ownPhotoPath } from "./profilePhoto.js";
const FILE = /^[a-z0-9-]+\.[a-z0-9]+$/;
function groupPhotoPath(group) {
  const path = String(group.photo_url || "").split("/storage/v1/object/public/covers/")[1];
  const [folder, id, file, ...rest] = (path || "").split("/");
  return folder === "groups" && id === group.id && FILE.test(file || "") && !rest.length ? path : null;
}
async function takeGroupPhoto(bucket, user, group, url) {
  const from = ownPhotoPath(url, user);
  if (!from || from === ownPhotoPath(user.avatar_url, user)) return null;
  const to = `groups/${group.id}/${from.split("/").pop()}`;
  const { error } = await bucket.move(from, to);
  if (error) throw new Error(error.message);
  return bucket.getPublicUrl(to).data.publicUrl;
}
async function deleteGroupPhoto(bucket, group) {
  const path = groupPhotoPath(group);
  if (!path) return;
  const { error } = await bucket.remove([path]);
  if (error) console.error("Could not delete the old group photo:", error.message);
}
export {
  deleteGroupPhoto,
  groupPhotoPath,
  takeGroupPhoto
};
