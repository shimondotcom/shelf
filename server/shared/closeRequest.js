import { depositForRequest, depositsEnabled } from "./deposits.js";
import { deletePhotos } from "./handoverPhoto.js";
async function closeRequest(entities, photos, lr, more = {}) {
  await entities.LendingRequest.update(lr.id, { status: "cancelled", handover: null, ...more });
  await deletePhotos(photos, [lr.handover?.photo]).catch((e) => console.error("cancel photo", e?.message));
  if (!depositsEnabled()) return;
  const deposit = await depositForRequest(entities, lr.id);
  if (deposit) await entities.Deposit.update(deposit.id, { status: "cancelled" });
}
export {
  closeRequest
};
