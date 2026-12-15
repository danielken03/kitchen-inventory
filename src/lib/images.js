// ------------------------------------------------------------------
// Photo helpers for receipt and label scanning.
//
// Phone photos are often 4000+ pixels wide and several megabytes.
// The AI reads text fine at a much smaller size, so we shrink photos
// before sending them: faster uploads and lower AI costs.
// ------------------------------------------------------------------

/**
 * Shrinks an image file so its longest side is at most `maxSide` pixels,
 * and returns it as a JPEG Blob.
 */
export async function shrinkImage(file, maxSide = 1600, quality = 0.85) {
  const bitmap = await loadBitmap(file);

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  // Draw the picture onto an invisible canvas at the smaller size...
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff"; // white behind transparent PNGs
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);

  // ...then save the canvas as a JPEG.
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't read that photo."))), "image/jpeg", quality);
  });
}

/** Loads an image file so it can be drawn (works on all modern browsers). */
async function loadBitmap(file) {
  if (window.createImageBitmap) {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to the older method below (e.g. HEIC on some browsers)
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file isn't a photo this browser can open. Try a JPEG or PNG."));
    };
    img.src = url;
  });
}

/** Converts a Blob to plain base64 text (no "data:" prefix), for sending to a server. */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
