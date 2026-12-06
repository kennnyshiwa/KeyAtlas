import sharp from "sharp";

// Keep full-frame renders (no crop/upscale), while avoiding multi-megabyte
// originals in gallery thumbnails and WKWebView descriptions. Source URLs
// remain available in the original Geekhack thread.
export const IMGBB_DISPLAY_MAX_DIMENSION = 2560;
const DISPLAY_COPY_THRESHOLD = 1_000_000;
const HOSTED_IMAGE_MAX_BYTES = 9_000_000; // safely below Cloudflare's 10 MB limit

export async function prepareImportedImgBBImage(bytes: Buffer, contentType: string) {
  // Do not flatten animations or change small images unnecessarily.
  if (bytes.length <= DISPLAY_COPY_THRESHOLD) return { bytes, contentType };
  const metadata = await sharp(bytes, { limitInputPixels: 100_000_000 }).metadata();
  if ((metadata.pages ?? 1) > 1 || !["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
    if (bytes.length > HOSTED_IMAGE_MAX_BYTES) throw new Error("Animated/unsupported ImgBB image exceeds hosted image limit");
    return { bytes, contentType };
  }
  const pipeline = sharp(bytes, { limitInputPixels: 100_000_000 })
    .rotate()
    .resize({ width: IMGBB_DISPLAY_MAX_DIMENSION, height: IMGBB_DISPLAY_MAX_DIMENSION, fit: "inside", withoutEnlargement: true });
  const output = contentType === "image/jpeg"
    ? await pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer()
    : await pipeline.webp({ quality: 90 }).toBuffer();
  if (output.length > HOSTED_IMAGE_MAX_BYTES) throw new Error("Prepared ImgBB image exceeds hosted image limit");
  return { bytes: output, contentType: contentType === "image/jpeg" ? "image/jpeg" : "image/webp" };
}
