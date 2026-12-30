import { depositForRequest, depositsEnabled } from "./deposits.ts";
import { deletePhotos } from "./handoverPhoto.ts";

// Ends a borrow request whose book hasn't changed hands: the place, the photo of it and any
// deposit go too. photos: their bucket. more: what else to keep on the request.
export async function closeRequest(entities, photos, lr, more = {}) {
  await entities.LendingRequest.update(lr.id, { status: "cancelled", handover: null, ...more });
  // From here on it's cancelled, so what fails must not look like a failure.
  await deletePhotos(photos, [lr.handover?.photo]).catch((e) => console.error("cancel photo", e?.message));
  if (!depositsEnabled()) return;
  const deposit = await depositForRequest(entities, lr.id);
  if (deposit) await entities.Deposit.update(deposit.id, { status: "cancelled" });
}
