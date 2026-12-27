const SIZE = 320;
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

/**
 * Crops a photo to a centered square and shrinks it to a small JPEG in the
 * browser, so the original (and its location data) never leaves the device.
 * Throws with a message for the player when the file can't be used.
 */
export async function cropPhoto(file: File): Promise<Blob> {
  if (file.size > MAX_INPUT_BYTES) throw new Error("That photo is over 20 MB. Pick a smaller one.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Couldn't read that file. Try a JPG or PNG.");
  }

  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn't read that file. Try a JPG or PNG.");
  // JPEG has no transparency; without this, clear areas turn black
  context.fillStyle = "#151a2a";
  context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Couldn't read that file. Try a JPG or PNG.");
  return blob;
}
