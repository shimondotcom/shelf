const SIZE = 512;

// Crops the middle of a picture to a small square JPEG, so it loads fast everywhere. Drawing
// it again also drops what phones store inside photos, such as where they were taken.
// Throws when the browser can't open the file (HEIC outside Safari, or not a picture).
export async function squarePhoto(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // JPEG has no transparency
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not convert the picture");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
