/** The longest side after shrinking: sharp on a laptop screen, small enough to store. */
const maxSide = 1600;

/**
 * Re-encodes a photo from the camera (often 3–8 MB) as a JPEG of a few hundred KB. Anything the
 * browser cannot decode, such as HEIC in some browsers, is sent as it is and the API decides.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise<Blob>((resolve) =>
      canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.82),
    );
  } catch {
    return file;
  }
}
