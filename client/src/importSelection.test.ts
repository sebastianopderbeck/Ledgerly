import { describe, it, expect } from "vitest";
import { MAX_IMPORT_FILES, MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE, type TradingImportResultDTO } from "@ledgerly/shared";
import { IMPORT_PICKER_TYPES, checkImportSelection, tradingImportMessage } from "./importSelection.js";

const file = (name: string, type = "", size = 1) => new File([new Uint8Array(size)], name, { type });
const csv = (name = "Fund_Account.csv") => file(name, "text/csv");
const pdf = (name = "resumen.pdf") => file(name, "application/pdf");

const TYPE_MESSAGE = "Sólo se aceptan PDF, imágenes (PNG, JPG, HEIC), CSV o ZIP";

describe("IMPORT_PICKER_TYPES", () => {
  it("suma CSV y ZIP a los tipos de hoy y sigue sin pedir HEIC", () => {
    expect(IMPORT_PICKER_TYPES).toEqual(expect.arrayContaining([
      "application/pdf", "image/png", "image/jpeg", "text/csv", ".csv", "application/zip", ".zip",
    ]));
    expect(IMPORT_PICKER_TYPES).not.toContain("image/heic");
  });
});

describe("checkImportSelection", () => {
  it("acepta tres CSV", () => {
    expect(checkImportSelection([csv("a.csv"), csv("b.csv"), csv("c.csv")])).toBeNull();
  });

  it("acepta un zip", () => {
    expect(checkImportSelection([file("export.zip", "application/zip")])).toBeNull();
  });

  it("acepta un PDF, una imagen y un HEIC sin tipo", () => {
    expect(checkImportSelection([pdf()])).toBeNull();
    expect(checkImportSelection([file("a.png", "image/png")])).toBeNull();
    expect(checkImportSelection([file("IMG_1.HEIC")])).toBeNull();
  });

  it("reconoce CSV y ZIP por la extensión aunque el navegador informe otro tipo o ninguno", () => {
    expect(checkImportSelection([file("a.csv", "application/vnd.ms-excel"), file("B.CSV")])).toBeNull();
    expect(checkImportSelection([file("export.ZIP")])).toBeNull();
    expect(checkImportSelection([file("export.zip", "application/x-zip-compressed")])).toBeNull();
  });

  it("no acepta por el tipo un archivo sin extensión CSV o ZIP", () => {
    expect(checkImportSelection([file("export", "text/csv")])).toBe(TYPE_MESSAGE);
    expect(checkImportSelection([file("export", "application/zip")])).toBe(TYPE_MESSAGE);
    expect(checkImportSelection([file("datos.xls", "application/vnd.ms-excel")])).toBe(TYPE_MESSAGE);
  });

  it("rechaza dos PDF", () => {
    expect(checkImportSelection([pdf("a.pdf"), pdf("b.pdf")])).toBe("Los PDF y las imágenes se suben de a uno");
  });

  it("rechaza mezclar un PDF con un CSV", () => {
    expect(checkImportSelection([pdf(), csv()])).toBe("Los PDF y las imágenes se suben de a uno");
  });

  it("rechaza un .txt con el mensaje de tipos", () => {
    expect(checkImportSelection([file("notas.txt", "text/plain")])).toBe(TYPE_MESSAGE);
    expect(checkImportSelection([csv(), file("notas.txt", "text/plain")])).toBe(TYPE_MESSAGE);
  });

  it("rechaza más de 10 archivos", () => {
    const eleven = Array.from({ length: MAX_IMPORT_FILES + 1 }, (_, n) => csv(`f${n}.csv`));
    expect(checkImportSelection(eleven)).toBe("Subí hasta 10 archivos");
    expect(checkImportSelection(eleven.slice(0, MAX_IMPORT_FILES))).toBeNull();
  });

  it("rechaza un archivo de más de 4 MB y deja pasar uno de exactamente 4 MB", () => {
    expect(checkImportSelection([file("g.csv", "text/csv", MAX_UPLOAD_BYTES + 1)])).toBe(UPLOAD_TOO_LARGE);
    expect(checkImportSelection([file("g.csv", "text/csv", MAX_UPLOAD_BYTES)])).toBeNull();
  });
});

describe("tradingImportMessage", () => {
  const result = (overrides: Partial<TradingImportResultDTO>): TradingImportResultDTO => ({
    kind: "trading", status: "imported", nuevos: 21, repetidos: 2, ignorados: 0, cuentas: [],
    desde: "2026-03-01", hasta: "2026-06-12", ...overrides,
  });

  it("cuenta los movimientos nuevos y los que ya estaban", () => {
    expect(tradingImportMessage(result({}))).toBe("Trading: 21 movimientos nuevos (2 ya estaban)");
  });

  it("usa el singular con un solo movimiento", () => {
    expect(tradingImportMessage(result({ nuevos: 1, repetidos: 1 }))).toBe("Trading: 1 movimiento nuevo (1 ya estaba)");
  });

  it("avisa cuando el export ya estaba importado", () => {
    expect(tradingImportMessage(result({ status: "duplicate", nuevos: 0 }))).toBe("Ese export de trading ya estaba importado");
  });
});
