import { describe, it, expect } from "vitest";
import { isImageFile } from "./imageFiles.js";

describe("isImageFile", () => {
  it("acepta PNG, JPG y HEIC por tipo o por nombre", () => {
    expect(isImageFile({ mimeType: "image/png", fileName: "" })).toBe(true);
    expect(isImageFile({ mimeType: "image/jpeg", fileName: "x" })).toBe(true);
    expect(isImageFile({ mimeType: "application/octet-stream", fileName: "IMG_0001.HEIC" })).toBe(true);
    expect(isImageFile({ mimeType: "application/octet-stream", fileName: "captura.JPG" })).toBe(true);
  });

  it("rechaza PDFs, GIFs y otros tipos", () => {
    expect(isImageFile({ mimeType: "application/pdf", fileName: "cupon.pdf" })).toBe(false);
    expect(isImageFile({ mimeType: "image/gif", fileName: "logo.gif" })).toBe(false);
    expect(isImageFile({ mimeType: "text/html", fileName: "" })).toBe(false);
  });
});
