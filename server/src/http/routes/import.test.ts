import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";

vi.mock("../../pdf/extract.js", () => ({ extractPdfText: vi.fn() }));
import { extractPdfText } from "../../pdf/extract.js";
vi.mock("../../ocr/recognizeImage.js", () => ({ recognizeImage: vi.fn() }));
import { recognizeImage } from "../../ocr/recognizeImage.js";
import { MortgageCouponModel } from "../../db/models.js";
import { baseScenarioFiles, exportZip } from "../../testing/tradingFixtures.js";
import { createApp } from "../app.js";
import { MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE } from "@ledgerly/shared";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);
const mocked = vi.mocked(extractPdfText);
const meta = { producer: null, creator: null, pageCount: 1, encrypted: false };
const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const couponText = read("../../parsers/__fixtures__/icbc-mortgage.sample.txt");
const statementText = read("../../parsers/__fixtures__/icbc.sample.txt");
const autoText = read("../../parsers/__fixtures__/auto-plan.sample.txt");
const mockedOcr = vi.mocked(recognizeImage);
const imageObservations = read("../../parsers/__fixtures__/icbc-mortgage-image.sample.txt")
  .trim()
  .split("\n")
  .map((text, index) => ({ text, x: 0.04, y: 0.1 * (index + 1), height: 0.03 }));
const UNSUPPORTED_FILE = "Sólo se aceptan PDF, imágenes (PNG, JPG, HEIC), CSV o ZIP";

const seedPreviousCoupon = () =>
  MortgageCouponModel.create({
    userId: auth.userId, prestamoNro: "0000000001", cuotaNro: 2, fechaDebito: new Date("2025-10-17"), capital: 1, intereses: 1,
    seguroIncendio: 1, totalDebitado: 3, cuotaPuraUva: 499.9, cotizacionUva: 2200, tea: 9.5, tna: 9.1, cft: 11.2,
    sourceFileName: "cupon-2.pdf", sourceHash: "hash-2",
  });

describe("POST /api/import", () => {
  it("importa un cupón (kind coupon, 201)", async () => {
    mocked.mockResolvedValue({ text: couponText, meta });
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "c.pdf");
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("coupon");
    expect(res.body.coupon.cuotaNro).toBe(1);
  });

  it("reimportar el mismo cupón devuelve duplicate (200)", async () => {
    mocked.mockResolvedValue({ text: couponText, meta });
    await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "c.pdf");
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "c.pdf");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("duplicate");
  });

  it("importa un extracto (kind statement, 201)", async () => {
    mocked.mockResolvedValue({ text: statementText, meta });
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "s.pdf");
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("statement");
    expect(res.body.transactionCount).toBeGreaterThan(0);
  });

  it("documento no reconocido → 422", async () => {
    mocked.mockResolvedValue({ text: "documento cualquiera sin marcadores conocidos", meta });
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "x.pdf");
    expect(res.status).toBe(422);
  });

  it("sin archivo → 400", async () => {
    const res = await auth.api.post("/api/import");
    expect(res.status).toBe(400);
  });
});

describe("POST /api/import (auto)", () => {
  it("importa un cupón de auto (kind auto, 201)", async () => {
    mocked.mockResolvedValue({ text: autoText, meta });
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "auto.pdf");
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("auto");
    expect(res.body.coupon.cuotaNro).toBe(2);
  });

  it("reimportar el mismo cupón de auto devuelve duplicate (200)", async () => {
    mocked.mockResolvedValue({ text: autoText, meta });
    await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "auto.pdf");
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "auto.pdf");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("duplicate");
  });
});

describe("POST /api/import (validación de archivo)", () => {
  it("rechaza un archivo que no es PDF → 400", async () => {
    mocked.mockResolvedValue({ text: statementText, meta });
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("no soy un pdf"), { filename: "notas.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/pdf/i);
  });

  it("no llega a extraer texto si el archivo no es PDF", async () => {
    mocked.mockClear();
    mocked.mockResolvedValue({ text: statementText, meta });
    await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("no soy un pdf"), { filename: "notas.txt", contentType: "text/plain" });
    expect(mocked).not.toHaveBeenCalled();
  });

  it("rechaza un archivo más grande que el límite → 413", async () => {
    mocked.mockResolvedValue({ text: statementText, meta });
    const tooBig = Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0x20);
    const res = await auth.api
      .post("/api/import")
      .attach("file", tooBig, { filename: "enorme.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(413);
    expect(res.body.error).toBe(UPLOAD_TOO_LARGE);
  });

  it("un archivo de exactamente 4 MB pasa el límite", async () => {
    mocked.mockResolvedValue({ text: "documento cualquiera sin marcadores conocidos", meta });
    const res = await auth.api.post("/api/import").attach("file", Buffer.alloc(MAX_UPLOAD_BYTES, 0x20), "x.pdf");
    expect(res.status).toBe(422);
  });

  it("acepta un PDF justo por debajo del límite", async () => {
    mocked.mockResolvedValue({ text: statementText, meta });
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.alloc(1024, 0x20), { filename: "chico.pdf", contentType: "application/pdf" });
    expect([200, 201]).toContain(res.status);
  });
});

describe("POST /api/import (eficiencia)", () => {
  it("extrae el texto del PDF una sola vez por subida", async () => {
    mocked.mockClear();
    mocked.mockResolvedValue({ text: statementText, meta });
    await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("statement-unico-para-conteo"), "s.pdf");
    expect(mocked).toHaveBeenCalledTimes(1);
  });

  it("extrae el texto una sola vez también para un cupón", async () => {
    mocked.mockClear();
    mocked.mockResolvedValue({ text: couponText, meta });
    await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("cupon-unico-para-conteo"), "c.pdf");
    expect(mocked).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/import (PDF con contraseña)", () => {
  it("responde 422 con un mensaje claro", async () => {
    mocked.mockRejectedValue(Object.assign(new Error("No password given"), { name: "PasswordException" }));
    const res = await auth.api.post("/api/import").attach("file", Buffer.from("pdf"), "protegido.pdf");
    expect(res.status).toBe(422);
    expect(res.body.error).toBe("El PDF está protegido con contraseña");
  });
});

describe("POST /api/import (captura del crédito)", () => {
  beforeEach(() => {
    mockedOcr.mockReset();
    mockedOcr.mockResolvedValue(imageObservations);
  });

  it("importa un PNG como cupón del crédito (kind coupon, 201)", async () => {
    await seedPreviousCoupon();
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("png"), { filename: "cuota-3.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("coupon");
    expect(res.body.coupon.cuotaNro).toBe(3);
  });

  it("acepta una captura HEIC del iPhone aunque llegue como octet-stream", async () => {
    await seedPreviousCoupon();
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("heic"), { filename: "IMG_0001.HEIC", contentType: "application/octet-stream" });
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("coupon");
  });

  it("lee la imagen con OCR y no con el extractor de PDF", async () => {
    await seedPreviousCoupon();
    mocked.mockClear();
    await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("png"), { filename: "cuota-3.png", contentType: "image/png" });
    expect(mocked).not.toHaveBeenCalled();
    expect(mockedOcr).toHaveBeenCalledTimes(1);
  });

  it("sin cupón previo responde 422 con el mensaje", async () => {
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("png"), { filename: "cuota-3.png", contentType: "image/png" });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe("Importá primero un cupón PDF del préstamo");
  });

  it("una imagen que no es la captura del crédito responde 422", async () => {
    await seedPreviousCoupon();
    mockedOcr.mockResolvedValue([{ text: "Mercado Pago", x: 0.04, y: 0.1, height: 0.03 }]);
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("png"), { filename: "otra.png", contentType: "image/png" });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe("No se reconoció la captura del cupón");
  });

  it("rechaza un tipo no soportado nombrando PDF e imágenes", async () => {
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("x"), { filename: "notas.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(UNSUPPORTED_FILE);
  });
});

describe("POST /api/import (export de trading)", () => {
  it("importa el zip del escenario base (kind trading, 201)", async () => {
    const res = await auth.api.post("/api/import").attach("file", exportZip(baseScenarioFiles()), "export.zip");
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("trading");
  });

  it("reimportar el mismo zip devuelve duplicate (200)", async () => {
    await auth.api.post("/api/import").attach("file", exportZip(baseScenarioFiles()), "export.zip");
    const res = await auth.api.post("/api/import").attach("file", exportZip(baseScenarioFiles()), "export.zip");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("duplicate");
  });

  it("importa los seis CSV en el mismo request", async () => {
    const request = Object.entries(baseScenarioFiles()).reduce(
      (acc, [name, text]) => acc.attach("file", Buffer.from(text), { filename: name, contentType: "text/csv" }),
      auth.api.post("/api/import"),
    );
    const res = await request;
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("trading");
  });

  it("un CSV que no se reconoce responde 422", async () => {
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("a,b\n1,2\n"), { filename: "otro.csv", contentType: "text/csv" });
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("No reconozco este CSV del exchange");
  });

  it("un zip corrupto responde 422", async () => {
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("esto no es un zip"), { filename: "roto.zip", contentType: "application/zip" });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe("No pude abrir el zip del export");
  });

  it("dos PDF juntos responden 400", async () => {
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("a"), { filename: "a.pdf", contentType: "application/pdf" })
      .attach("file", Buffer.from("b"), { filename: "b.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Los PDF y las imágenes se suben de a uno");
  });

  it("un PDF mezclado con un CSV responde 400", async () => {
    const res = await auth.api
      .post("/api/import")
      .attach("file", Buffer.from("a"), { filename: "a.pdf", contentType: "application/pdf" })
      .attach("file", Buffer.from("b"), { filename: "b.csv", contentType: "text/csv" });
    expect(res.status).toBe(400);
  });

  it("más de 10 archivos responde 400", async () => {
    const request = Array.from({ length: 11 }, (_, index) => `f${index}.csv`).reduce(
      (acc, name) => acc.attach("file", Buffer.from("x"), { filename: name, contentType: "text/csv" }),
      auth.api.post("/api/import"),
    );
    const res = await request;
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Subí hasta 10 archivos");
  });
});
