import { describe, expect, it } from "vitest";

import {
  EDIT_IMAGE_UPLOAD_TARGET_BYTES,
  formatFileSize,
  getCompressedImageName,
  getScaledDimensions,
  shouldCompressEditImage
} from "@/components/image-edit-compression";

describe("image edit compression helpers", () => {
  it("formats upload sizes for user feedback", () => {
    expect(formatFileSize(800)).toBe("1 KB");
    expect(formatFileSize(600 * 1024)).toBe("600 KB");
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe("2.4 MB");
  });

  it("decides when edit uploads need compression", () => {
    expect(shouldCompressEditImage({ size: EDIT_IMAGE_UPLOAD_TARGET_BYTES })).toBe(false);
    expect(shouldCompressEditImage({ size: EDIT_IMAGE_UPLOAD_TARGET_BYTES + 1 })).toBe(true);
    expect(shouldCompressEditImage({ size: EDIT_IMAGE_UPLOAD_TARGET_BYTES, type: "image/webp" })).toBe(true);
  });

  it("keeps compressed file names compatible with upstream image types", () => {
    expect(getCompressedImageName("portrait.png", "image/jpeg")).toBe("portrait.compressed.jpg");
    expect(getCompressedImageName("portrait", "image/jpeg")).toBe("portrait.compressed.jpg");
  });

  it("scales dimensions without producing zero-sized canvases", () => {
    expect(getScaledDimensions(4096, 2048, 0.5)).toEqual({ width: 2048, height: 1024 });
    expect(getScaledDimensions(1, 1, 0.1)).toEqual({ width: 1, height: 1 });
  });
});
