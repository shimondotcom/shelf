// A photo of where a book was left to be picked up. It can show someone's front door, so it's in a
// private bucket ("handover") and seen only through links that stop working after an hour, made
// for the two people in the loan. In WhatsApp it's sent as a picture.
//
//   <request id>/<uuid>.jpg        on a plan, as handover.photo
//   drafts/<user id>/<uuid>.jpg    sent to Dewey, who is asking whether to pass it on
//
// It goes when its plan goes (handover.ts), and the daily sweep takes whatever was left behind.
export const BUCKET = "handover";
const HOUR = 60 * 60 * 1000;
const NAME = "[0-9a-f-]{36}\\.jpg";

export const newPhotoPath = (folder) => `${folder}/${crypto.randomUUID()}.jpg`;
export const draftFolder = (user) => `drafts/${user.id}`;
// Someone's own draft, and nobody else's.
export const ownDraft = (path, user) => new RegExp(`^${draftFolder(user).replace(/[^\w/-]/g, "\\$&")}/${NAME}$`).test(String(path || ""));

export async function savePhoto(bucket, path, jpeg) {
  const { error } = await bucket.upload(path, jpeg, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return path;
}

export async function photoLink(bucket, path) {
  if (!path) return null;
  const { data, error } = await bucket.createSignedUrl(path, 60 * 60);
  if (error) console.error("handover photo link", error.message);
  return data?.signedUrl || null;
}

// Best effort: a file that's left over is taken by the sweep.
export async function deletePhotos(bucket, paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  const { error } = await bucket.remove(list);
  if (error) console.error("handover photo delete", error.message);
}

async function filesIn(bucket, folder) {
  const { data, error } = await bucket.list(folder, { limit: 1000 });
  if (error) throw new Error(error.message);
  return data || [];
}

export const deleteDrafts = async (bucket, user) => deletePhotos(bucket, (await filesIn(bucket, draftFolder(user))).map((f) => `${draftFolder(user)}/${f.name}`));

// Every photo that no plan has any more, and drafts nobody said yes to within a day.
// keep: the paths that are on a plan now
export async function sweepPhotos(bucket, keep, now = Date.now()) {
  const drafts = (await filesIn(bucket, "drafts")).map((f) => `drafts/${f.name}`);
  const folders = (await filesIn(bucket, "")).map((f) => f.name).filter((name) => name !== "drafts");
  for (const folder of [...folders, ...drafts]) {
    const hours = folder.startsWith("drafts/") ? 24 : 1; // one that was just saved may not be on its plan yet
    const old = (await filesIn(bucket, folder)).filter((f) => !keep.has(`${folder}/${f.name}`) && now - new Date(f.created_at).getTime() > hours * HOUR);
    await deletePhotos(bucket, old.map((f) => `${folder}/${f.name}`));
  }
}
