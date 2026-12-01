import { describe, it, expect } from "vitest";
import { imageFileName, isImageFile } from "./imageFiles.js";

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

describe("imageFileName", () => {
  it("le agrega la extensión de su tipo, sin importar mayúsculas", () => {
    expect(imageFileName("imagen-2", "image/png")).toBe("imagen-2.png");
    expect(imageFileName("imagen-2", "IMAGE/JPEG")).toBe("imagen-2.jpg");
    expect(imageFileName("imagen-2", "image/heic")).toBe("imagen-2.heic");
  });

  it("con un tipo que no es imagen deja el nombre como está", () => {
    expect(imageFileName("imagen-2", "application/octet-stream")).toBe("imagen-2");
  });
});
