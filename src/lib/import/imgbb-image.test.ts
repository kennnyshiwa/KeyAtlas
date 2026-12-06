import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { prepareImportedImgBBImage } from "./imgbb-image";

describe("ImgBB display copies", () => {
  it("bounds a large original without cropping and preserves the portrait ratio", async () => {
    const jpeg = await sharp({ create: { width: 3000, height: 4500, channels: 3, background: "red" } }).jpeg().toBuffer();
    // Legal trailing padding simulates a large JPEG without a binary fixture.
    const original = Buffer.concat([jpeg, Buffer.alloc(11_000_000)]);
    const result = await prepareImportedImgBBImage(original, "image/jpeg");
    const metadata = await sharp(result.bytes).metadata();
    expect(result.bytes.length).toBeLessThan(1_000_000);
    expect(result.contentType).toBe("image/jpeg");
    expect(metadata.height).toBe(2560);
    expect(metadata.width).toBe(1707);
  });
  it("keeps transparent PNG content transparent when making a display copy", async () => {
    const png = await sharp({ create: { width: 5, height: 5, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 0.5 } } }).png().toBuffer();
    const result = await prepareImportedImgBBImage(Buffer.concat([png, Buffer.alloc(1_000_000)]), "image/png");
    expect(result.contentType).toBe("image/webp");
    expect((await sharp(result.bytes).metadata()).hasAlpha).toBe(true);
  });
  it("does not re-encode small images", async () => {
    const bytes = Buffer.from("small fixture");
    expect(await prepareImportedImgBBImage(bytes, "image/gif")).toEqual({ bytes, contentType: "image/gif" });
  });
});
