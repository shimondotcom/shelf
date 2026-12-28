const BUCKET = "handover";
const HOUR = 60 * 60 * 1e3;
const NAME = "[0-9a-f-]{36}\\.jpg";
const newPhotoPath = (folder) => `${folder}/${crypto.randomUUID()}.jpg`;
const draftFolder = (user) => `drafts/${user.id}`;
const ownDraft = (path, user) => new RegExp(`^${draftFolder(user).replace(/[^\w/-]/g, "\\$&")}/${NAME}$`).test(String(path || ""));
async function savePhoto(bucket, path, jpeg) {
  const { error } = await bucket.upload(path, jpeg, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return path;
}
async function photoLink(bucket, path) {
  if (!path) return null;
  const { data, error } = await bucket.createSignedUrl(path, 60 * 60);
  if (error) console.error("handover photo link", error.message);
  return data?.signedUrl || null;
}
async function deletePhotos(bucket, paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  const { error } = await bucket.remove(list);
  if (error) console.error("handover photo delete", error.message);
}
async function filesIn(bucket, folder) {
  const { data, error } = await bucket.list(folder, { limit: 1e3 });
  if (error) throw new Error(error.message);
  return data || [];
}
const deleteDrafts = async (bucket, user) => deletePhotos(bucket, (await filesIn(bucket, draftFolder(user))).map((f) => `${draftFolder(user)}/${f.name}`));
async function sweepPhotos(bucket, keep, now = Date.now()) {
  const drafts = (await filesIn(bucket, "drafts")).map((f) => `drafts/${f.name}`);
  const folders = (await filesIn(bucket, "")).map((f) => f.name).filter((name) => name !== "drafts");
  for (const folder of [...folders, ...drafts]) {
    const hours = folder.startsWith("drafts/") ? 24 : 1;
    const old = (await filesIn(bucket, folder)).filter((f) => !keep.has(`${folder}/${f.name}`) && now - new Date(f.created_at).getTime() > hours * HOUR);
    await deletePhotos(bucket, old.map((f) => `${folder}/${f.name}`));
  }
}
export {
  BUCKET,
  deleteDrafts,
  deletePhotos,
  draftFolder,
  newPhotoPath,
  ownDraft,
  photoLink,
  savePhoto,
  sweepPhotos
};
