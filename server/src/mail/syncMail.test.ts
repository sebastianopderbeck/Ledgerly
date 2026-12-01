import { Types } from "mongoose";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { StatementDTO } from "@ledgerly/shared";
import { withDb } from "../testing/withDb.js";
import { FAKE_RECEIVED_AT, fakeMailClient, fakePdfBytes, pdfPart } from "../testing/mailFixtures.js";
import { GmailApiError, GmailAuthError } from "../gmail/gmailClient.js";
import { MailAttachmentModel, MailSyncRunModel } from "../db/models.js";
import {
  CouponImageMismatchError, CouponImageTotalsError, EncryptedPdfError, ImageTooLargeError, InvalidAutoCouponError, InvalidCouponError,
  InvalidPayslipError, InvalidStatementDatesError, MissingPreviousCouponError, NoTransactionsError, OcrFailedError, OcrUnavailableError,
  UnreadableImageError, UnrecognizedCouponImageError, UnsupportedFormatError,
} from "../ingestion/errors.js";
import { MAX_PDF_BYTES, type ImportPdfInput, type ImportPdfOutcome } from "../import/importPdf.js";
import type { MailClient } from "./mailClient.js";
import {
  classifyImportError, findLastMailRun, MAIL_LIST_LIMIT, NO_PDF_PART_ID, runMailSync, selectPendingMessages, syncMail,
} from "./syncMail.js";

const USER_ID = new Types.ObjectId();

withDb();

const gmail = (client: MailClient) => ({ userId: USER_ID, source: "gmail" as const, openClient: async () => client });
const icloud = (client: MailClient) => ({ userId: USER_ID, source: "icloud" as const, openClient: async () => client });

const statementDto = (id: string): StatementDTO => ({
  id, issuer: "visa_signature", cardLabel: "Visa Signature ****1234", last4: "1234",
  closingDate: "2026-09-25", dueDate: "2026-10-06",
  totals: {
    totalConsumos: { ars: 3000, usd: 0 }, saldoActual: { ars: 3000, usd: 0 },
    pagoMinimo: { ars: 300, usd: 0 }, saldoAnterior: { ars: 0, usd: 0 },
  },
  sourceFileName: "resumen-sintetico.pdf", needsReview: false, reconciliation: { ok: true, entries: [] },
  transactionCount: 3, uploadedAt: "2026-09-28T12:00:00.000Z",
});

const statementOutcome = (status: "imported" | "duplicate", id: string): ImportPdfOutcome => ({
  result: { kind: "statement", status, statement: statementDto(id), transactionCount: 3 },
  file: {
    id, kind: "statement", fileName: "resumen-sintetico.pdf", uploadedAt: "2026-09-28T12:00:00.000Z",
    documentDate: "2026-09-25", description: "Visa Signature ****1234 · 3 movimientos", needsReview: false,
  },
});

const couponOutcome = (status: "imported" | "duplicate", id: string): ImportPdfOutcome => ({
  result: {
    kind: "coupon",
    status,
    coupon: {
      id, prestamoNro: "000000001", cuotaNro: 7, fechaDebito: "2026-11-17", capital: 1000, intereses: 500, seguroIncendio: 100,
      totalDebitado: 1600, cuotaPuraUva: 1.5, cotizacionUva: 1000, capitalUva: 1, interesUva: 0.5, tea: 5, tna: 4.9, cft: 6,
      tipoCambioUsd: null, tipoCambioSource: null, totalUsd: null,
    },
  },
  file: {
    id, kind: "coupon", fileName: "captura-sintetica.png", uploadedAt: "2026-11-17T12:00:00.000Z",
    documentDate: "2026-11-17", description: "Cuota 7", needsReview: false,
  },
});

const importByName = (outcomes: Record<string, ImportPdfOutcome | Error>) =>
  vi.fn(async ({ fileName }: ImportPdfInput): Promise<ImportPdfOutcome> => {
    const outcome = outcomes[fileName];
    if (!outcome) throw new UnsupportedFormatError();
    if (outcome instanceof Error) throw outcome;
    return outcome;
  });

const ticking = () => {
  let millis = Date.parse("2026-10-03T12:00:00.000Z");
  return () => {
    millis += 1000;
    return new Date(millis);
  };
};

const summaryOf = (items: { fileName: string; outcome: string; kind: string | null; documentId: string | null }[]) =>
  items.map(({ fileName, outcome, kind, documentId }) => ({ fileName, outcome, kind, documentId }));

describe("selectPendingMessages", () => {
  it("sin registro, todos están pendientes en el orden de Gmail", () => {
    expect(selectPendingMessages(["msg-3", "msg-2", "msg-1"], [], 10)).toEqual({ batch: ["msg-3", "msg-2", "msg-1"], hasMore: false });
  });

  it("saltea los ya resueltos y retoma los que tienen alguna parte fallida", () => {
    const ledger = [
      { messageId: "msg-1", partId: "1", outcome: "imported" as const },
      { messageId: "msg-2", partId: "1", outcome: "imported" as const },
      { messageId: "msg-2", partId: "2", outcome: "failed" as const },
      { messageId: "msg-3", partId: "-", outcome: "skipped" as const },
    ];
    expect(selectPendingMessages(["msg-4", "msg-3", "msg-2", "msg-1"], ledger, 10))
      .toEqual({ batch: ["msg-4", "msg-2"], hasMore: false });
  });

  it("toma los primeros max y avisa que quedan más", () => {
    expect(selectPendingMessages(["msg-3", "msg-2", "msg-1"], [], 2)).toEqual({ batch: ["msg-3", "msg-2"], hasMore: true });
  });
});

describe("classifyImportError", () => {
  it("un error de ingestión es omitido con su motivo y sin tipo", () => {
    expect(classifyImportError(new UnsupportedFormatError()))
      .toEqual({ outcome: "skipped", detail: "Formato de resumen no reconocido", kind: null });
    expect(classifyImportError(new EncryptedPdfError()))
      .toEqual({ outcome: "skipped", detail: "El PDF está protegido con contraseña", kind: null });
  });

  it("un documento reconocido que no se pudo leer guarda su tipo", () => {
    expect(classifyImportError(new NoTransactionsError())).toMatchObject({ outcome: "skipped", kind: "statement" });
    expect(classifyImportError(new InvalidStatementDatesError())).toMatchObject({ outcome: "skipped", kind: "statement" });
    expect(classifyImportError(new InvalidCouponError())).toMatchObject({ outcome: "skipped", kind: "coupon" });
    expect(classifyImportError(new InvalidAutoCouponError())).toMatchObject({ outcome: "skipped", kind: "auto" });
    expect(classifyImportError(new InvalidPayslipError())).toMatchObject({ outcome: "skipped", kind: "payslip" });
  });

  it("una captura reconocida que no cierra guarda el tipo cupón", () => {
    expect(classifyImportError(new CouponImageTotalsError())).toMatchObject({ outcome: "skipped", kind: "coupon" });
    expect(classifyImportError(new CouponImageMismatchError())).toMatchObject({ outcome: "skipped", kind: "coupon" });
    expect(classifyImportError(new MissingPreviousCouponError())).toMatchObject({ outcome: "skipped", kind: "coupon" });
    expect(classifyImportError(new UnrecognizedCouponImageError()))
      .toEqual({ outcome: "skipped", detail: "No se reconoció la captura del cupón", kind: null });
  });

  it("una imagen dañada o demasiado grande es omitida para no releerla", () => {
    expect(classifyImportError(new UnreadableImageError()))
      .toEqual({ outcome: "skipped", detail: "La imagen está dañada o no se puede leer", kind: null });
    expect(classifyImportError(new ImageTooLargeError()))
      .toEqual({ outcome: "skipped", detail: "La imagen es demasiado grande para leerla", kind: null });
  });

  it("un OCR que no anduvo es fallido para reintentarlo", () => {
    expect(classifyImportError(new OcrFailedError()))
      .toEqual({ outcome: "failed", detail: "No se pudo leer el texto de la imagen", kind: null });
    expect(classifyImportError(new OcrUnavailableError()))
      .toEqual({ outcome: "failed", detail: "La lectura de imágenes sólo funciona en macOS", kind: null });
  });

  it("cualquier otro error es fallido, con su mensaje o «Error inesperado»", () => {
    expect(classifyImportError(new Error("Mongo se cayó"))).toEqual({ outcome: "failed", detail: "Mongo se cayó", kind: null });
    expect(classifyImportError(new Error(""))).toEqual({ outcome: "failed", detail: "Error inesperado", kind: null });
    expect(classifyImportError("texto")).toEqual({ outcome: "failed", detail: "Error inesperado", kind: null });
  });
});

describe("syncMail", () => {
  it("un documento reconocido que no se puede leer queda omitido con su tipo", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "resumen-roto.pdf")] }]);
    const importPdf = importByName({ "resumen-roto.pdf": new NoTransactionsError() });
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    expect(summaryOf(run.items)).toEqual([{ fileName: "resumen-roto.pdf", outcome: "skipped", kind: "statement", documentId: null }]);
  });

  it("registra importados, duplicados y omitidos en el registro y en la corrida", async () => {
    const client = fakeMailClient([
      { id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf")] },
      { id: "msg-2", pdfParts: [pdfPart("1", "resumen-repetido.pdf")] },
      { id: "msg-3", pdfParts: [pdfPart("2", "factura-ajena.pdf")] },
    ]);
    const importPdf = importByName({
      "resumen-sintetico.pdf": statementOutcome("imported", "stmt-1"),
      "resumen-repetido.pdf": statementOutcome("duplicate", "stmt-0"),
    });
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf, now: ticking() });
    expect(run).toMatchObject({ trigger: "manual", status: "ok", error: null, messagesChecked: 3, hasMore: false });
    expect(summaryOf(run.items)).toEqual([
      { fileName: "resumen-sintetico.pdf", outcome: "imported", kind: "statement", documentId: "stmt-1" },
      { fileName: "resumen-repetido.pdf", outcome: "duplicate", kind: "statement", documentId: "stmt-0" },
      { fileName: "factura-ajena.pdf", outcome: "skipped", kind: null, documentId: null },
    ]);
    expect(run.items.map(({ detail }) => detail)).toEqual([
      "Visa Signature ****1234 · 3 movimientos", "Visa Signature ****1234 · 3 movimientos", "Formato de resumen no reconocido",
    ]);
    expect(run.items[0].receivedAt).toBe(FAKE_RECEIVED_AT);
    expect(client.listMessageIds).toHaveBeenCalledWith(MAIL_LIST_LIMIT);
    expect(importPdf).toHaveBeenCalledWith({ userId: USER_ID, data: fakePdfBytes("msg-1", "1"), fileName: "resumen-sintetico.pdf" });
    expect(await MailAttachmentModel.countDocuments({ userId: USER_ID })).toBe(3);
    expect(await MailSyncRunModel.countDocuments({ userId: USER_ID })).toBe(1);
  });

  it("una segunda corrida no vuelve a leer los mails ya procesados", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf")] }]);
    const importPdf = importByName({ "resumen-sintetico.pdf": statementOutcome("imported", "stmt-1") });
    await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    client.getMessage.mockClear();
    const second = await syncMail({ ...gmail(client), trigger: "job", importPdf });
    expect(client.getMessage).not.toHaveBeenCalled();
    expect(second).toMatchObject({ trigger: "job", status: "ok", messagesChecked: 0, items: [] });
    expect(await MailSyncRunModel.countDocuments({ userId: USER_ID })).toBe(2);
  });

  it("un adjunto que falló se reintenta y pasa a importado", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf")] }]);
    const importPdf = vi.fn<(input: ImportPdfInput) => Promise<ImportPdfOutcome>>()
      .mockRejectedValueOnce(new Error("Mongo se cayó"))
      .mockResolvedValueOnce(statementOutcome("imported", "stmt-1"));
    const first = await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    expect(first.status).toBe("ok");
    expect(first.items).toMatchObject([{ outcome: "failed", detail: "Mongo se cayó" }]);
    const second = await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    expect(second.items).toMatchObject([{ outcome: "imported", documentId: "stmt-1" }]);
    expect(client.getMessage).toHaveBeenCalledTimes(2);
    expect(await MailAttachmentModel.countDocuments({ userId: USER_ID })).toBe(1);
  });

  it("un adjunto de más de 15 MB queda omitido sin bajarlo", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "enorme.pdf", MAX_PDF_BYTES + 1)] }]);
    const importPdf = importByName({});
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    expect(run.items).toMatchObject([{ fileName: "enorme.pdf", outcome: "skipped", detail: "Supera el máximo de 15 MB" }]);
    expect(client.downloadPart).not.toHaveBeenCalled();
    expect(importPdf).not.toHaveBeenCalled();
  });

  it("un mail sin PDF queda registrado con partId «-» y no se relee", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [] }]);
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}) });
    expect(run.items).toMatchObject([{ fileName: "(sin PDF adjunto)", outcome: "skipped", detail: "El mail no trae un PDF adjunto" }]);
    expect((await MailAttachmentModel.findOne({ userId: USER_ID }))?.partId).toBe(NO_PDF_PART_ID);
    client.getMessage.mockClear();
    await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}) });
    expect(client.getMessage).not.toHaveBeenCalled();
  });

  it("una captura se importa con el importador de imágenes y un PDF con el de PDF", async () => {
    const client = fakeMailClient([
      { id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf")], imageParts: [pdfPart("2", "captura-sintetica.png")] },
    ]);
    const importPdf = importByName({ "resumen-sintetico.pdf": statementOutcome("imported", "stmt-1") });
    const importImage = importByName({ "captura-sintetica.png": couponOutcome("imported", "cup-1") });
    const run = await syncMail({ ...icloud(client), trigger: "manual", importPdf, importImage });
    expect(summaryOf(run.items)).toEqual([
      { fileName: "resumen-sintetico.pdf", outcome: "imported", kind: "statement", documentId: "stmt-1" },
      { fileName: "captura-sintetica.png", outcome: "imported", kind: "coupon", documentId: "cup-1" },
    ]);
    expect(importPdf).toHaveBeenCalledOnce();
    expect(importImage).toHaveBeenCalledWith({ userId: USER_ID, data: fakePdfBytes("msg-1", "2"), fileName: "captura-sintetica.png" });
  });

  it("una imagen que no es un cupón queda omitida con el motivo y no se relee", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [], imageParts: [pdfPart("2", "foto.jpg")] }]);
    const importImage = importByName({ "foto.jpg": new UnrecognizedCouponImageError() });
    const run = await syncMail({ ...icloud(client), trigger: "manual", importPdf: importByName({}), importImage });
    expect(run.items).toMatchObject([{ fileName: "foto.jpg", outcome: "skipped", detail: "No se reconoció la captura del cupón", kind: null }]);
    client.getMessage.mockClear();
    await syncMail({ ...icloud(client), trigger: "job", importPdf: importByName({}), importImage });
    expect(client.getMessage).not.toHaveBeenCalled();
  });

  it("si el OCR falla la captura queda fallida y la próxima corrida la importa", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [], imageParts: [pdfPart("2", "captura-sintetica.png")] }]);
    const importImage = vi.fn<(input: ImportPdfInput) => Promise<ImportPdfOutcome>>()
      .mockRejectedValueOnce(new OcrFailedError())
      .mockResolvedValueOnce(couponOutcome("imported", "cup-1"));
    const first = await syncMail({ ...icloud(client), trigger: "job", importPdf: importByName({}), importImage });
    expect(first.items).toMatchObject([{ outcome: "failed", detail: "No se pudo leer el texto de la imagen" }]);
    const second = await syncMail({ ...icloud(client), trigger: "job", importPdf: importByName({}), importImage });
    expect(second.items).toMatchObject([{ outcome: "imported", kind: "coupon", documentId: "cup-1" }]);
  });

  it("una captura de más de 15 MB queda omitida sin bajarla", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [], imageParts: [pdfPart("2", "grande.png", MAX_PDF_BYTES + 1)] }]);
    const importImage = importByName({});
    const run = await syncMail({ ...icloud(client), trigger: "manual", importPdf: importByName({}), importImage });
    expect(run.items).toMatchObject([{ fileName: "grande.png", outcome: "skipped", detail: "Supera el máximo de 15 MB" }]);
    expect(client.downloadPart).not.toHaveBeenCalled();
    expect(importImage).not.toHaveBeenCalled();
  });

  it("un PDF con contraseña queda omitido con el motivo", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "protegido.pdf")] }]);
    const run = await syncMail({
      ...gmail(client), trigger: "manual", importPdf: importByName({ "protegido.pdf": new EncryptedPdfError() }),
    });
    expect(run.items).toMatchObject([{ outcome: "skipped", detail: "El PDF está protegido con contraseña" }]);
  });

  it("un GmailAuthError al listar deja una corrida con error, guardada y sin lanzar", async () => {
    const client = fakeMailClient([]);
    client.listMessageIds.mockRejectedValueOnce(new GmailAuthError("Gmail rechazó el refresh token (venció o fue revocado)."));
    const run = await syncMail({ ...gmail(client), trigger: "job", importPdf: importByName({}) });
    expect(run).toMatchObject({
      status: "error", error: "Gmail rechazó el refresh token (venció o fue revocado).", messagesChecked: 0, items: [],
    });
    expect(await MailSyncRunModel.countDocuments({ userId: USER_ID })).toBe(1);
  });

  it("un error inesperado fuera de la importación también termina en corrida con error", async () => {
    const client = fakeMailClient([]);
    client.listMessageIds.mockRejectedValueOnce(new Error("se rompió algo"));
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}) });
    expect(run).toMatchObject({ status: "error", error: "se rompió algo" });
  });

  it("un error al leer un mail a mitad de camino conserva lo procesado antes", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf")] }]);
    client.listMessageIds.mockResolvedValueOnce(["msg-1", "msg-borrado"]);
    const importPdf = importByName({ "resumen-sintetico.pdf": statementOutcome("imported", "stmt-1") });
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    expect(run).toMatchObject({ status: "error", error: "Gmail respondió 404.", messagesChecked: 1 });
    expect(run.items).toMatchObject([{ fileName: "resumen-sintetico.pdf", outcome: "imported" }]);
  });

  it("si Gmail falla al bajar el segundo PDF de un mail, ese PDF queda fallido y la próxima corrida lo importa", async () => {
    const client = fakeMailClient([
      { id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf"), pdfPart("2", "cupon-sintetico.pdf")] },
    ]);
    client.downloadPart
      .mockResolvedValueOnce(fakePdfBytes("msg-1", "1"))
      .mockRejectedValueOnce(new GmailApiError("Gmail respondió 500."));
    const importPdf = importByName({
      "resumen-sintetico.pdf": statementOutcome("imported", "stmt-1"),
      "cupon-sintetico.pdf": statementOutcome("imported", "stmt-2"),
    });
    const first = await syncMail({ ...gmail(client), trigger: "manual", importPdf, now: ticking() });
    expect(first).toMatchObject({ status: "error", error: "Gmail respondió 500." });
    expect(summaryOf(first.items)).toEqual([
      { fileName: "resumen-sintetico.pdf", outcome: "imported", kind: "statement", documentId: "stmt-1" },
      { fileName: "cupon-sintetico.pdf", outcome: "failed", kind: null, documentId: null },
    ]);
    const second = await syncMail({ ...gmail(client), trigger: "manual", importPdf });
    expect(second.status).toBe("ok");
    expect(summaryOf(second.items)).toEqual([
      { fileName: "cupon-sintetico.pdf", outcome: "imported", kind: "statement", documentId: "stmt-2" },
    ]);
    expect(importPdf).toHaveBeenCalledTimes(2);
  });

  it("con maxMessages avisa que quedan mails y la próxima corrida sigue", async () => {
    const client = fakeMailClient([
      { id: "msg-2", pdfParts: [pdfPart("1", "factura-a.pdf")] },
      { id: "msg-1", pdfParts: [pdfPart("1", "factura-b.pdf")] },
    ]);
    const first = await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}), maxMessages: 1 });
    expect(first).toMatchObject({ messagesChecked: 1, hasMore: true });
    expect(first.items.map(({ fileName }) => fileName)).toEqual(["factura-a.pdf"]);
    const second = await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}), maxMessages: 1 });
    expect(second).toMatchObject({ messagesChecked: 1, hasMore: false });
    expect(second.items.map(({ fileName }) => fileName)).toEqual(["factura-b.pdf"]);
  });

  it("guarda la fuente en la corrida y en el registro, y cierra el cliente", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "factura.pdf")] }]);
    const run = await syncMail({ ...icloud(client), trigger: "manual", importPdf: importByName({}) });
    expect(run.source).toBe("icloud");
    expect((await MailAttachmentModel.findOne({ userId: USER_ID }))?.source).toBe("icloud");
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it("el registro de una fuente no saltea los mails de la otra", async () => {
    const messages = [{ id: "msg-1", pdfParts: [pdfPart("1", "resumen-sintetico.pdf")] }];
    const importPdf = importByName({ "resumen-sintetico.pdf": statementOutcome("imported", "stmt-1") });
    await syncMail({ ...gmail(fakeMailClient(messages)), trigger: "manual", importPdf });
    const icloudClient = fakeMailClient(messages);
    const run = await syncMail({ ...icloud(icloudClient), trigger: "manual", importPdf });
    expect(icloudClient.getMessage).toHaveBeenCalledWith("msg-1");
    expect(run.messagesChecked).toBe(1);
    expect(await MailAttachmentModel.countDocuments({ userId: USER_ID })).toBe(2);
  });

  it("si no se puede abrir el cliente, la corrida queda en error", async () => {
    const run = await syncMail({
      userId: USER_ID, source: "icloud", trigger: "job", importPdf: importByName({}),
      openClient: async () => {
        throw new Error("iCloud rechazó el usuario o la contraseña de app.");
      },
    });
    expect(run).toMatchObject({
      source: "icloud", status: "error", error: "iCloud rechazó el usuario o la contraseña de app.", messagesChecked: 0, items: [],
    });
  });

  it("cierra el cliente aunque la corrida falle, y un error al cerrar no la cambia", async () => {
    const client = fakeMailClient([]);
    client.listMessageIds.mockRejectedValueOnce(new Error("se cortó la conexión"));
    client.close.mockRejectedValueOnce(new Error("logout falló"));
    const run = await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}) });
    expect(run).toMatchObject({ status: "error", error: "se cortó la conexión" });
    expect(client.close).toHaveBeenCalledTimes(1);
  });
});

describe("findLastMailRun", () => {
  it("sin corridas devuelve null", async () => {
    expect(await findLastMailRun(USER_ID, "gmail")).toBeNull();
  });

  it("devuelve la corrida más nueva con sus ítems", async () => {
    const client = fakeMailClient([{ id: "msg-1", pdfParts: [pdfPart("1", "factura.pdf")] }]);
    const clock = ticking();
    await syncMail({ ...gmail(client), trigger: "job", importPdf: importByName({}), now: clock });
    const latest = await syncMail({ ...gmail(client), trigger: "manual", importPdf: importByName({}), now: clock });
    expect(await findLastMailRun(USER_ID, "gmail")).toEqual(latest);
  });

  it("solo mira las corridas de la fuente pedida", async () => {
    await syncMail({ ...icloud(fakeMailClient([])), trigger: "manual", importPdf: importByName({}) });
    expect(await findLastMailRun(USER_ID, "gmail")).toBeNull();
    expect((await findLastMailRun(USER_ID, "icloud"))?.source).toBe("icloud");
  });
});

describe("runMailSync", () => {
  it("une las llamadas concurrentes de la misma fuente en una sola corrida", async () => {
    const openClient = vi.fn(async () => fakeMailClient([]));
    const manual = runMailSync(USER_ID, "gmail", openClient, "manual");
    const job = runMailSync(USER_ID, "gmail", openClient, "job");
    expect(job).toBe(manual);
    expect((await manual).trigger).toBe("manual");
    expect(openClient).toHaveBeenCalledTimes(1);
  });

  it("las corridas de fuentes distintas no se unen", async () => {
    const gmailRun = runMailSync(USER_ID, "gmail", vi.fn(async () => fakeMailClient([])), "manual");
    const icloudRun = runMailSync(USER_ID, "icloud", vi.fn(async () => fakeMailClient([])), "manual");
    expect(icloudRun).not.toBe(gmailRun);
    expect((await gmailRun).source).toBe("gmail");
    expect((await icloudRun).source).toBe("icloud");
  });

  it("cuando termina, la próxima llamada arranca otra corrida", async () => {
    const openClient = vi.fn(async () => fakeMailClient([]));
    await runMailSync(USER_ID, "gmail", openClient, "manual");
    await runMailSync(USER_ID, "gmail", openClient, "manual");
    expect(openClient).toHaveBeenCalledTimes(2);
    expect(await MailSyncRunModel.countDocuments({ userId: USER_ID })).toBe(2);
  });

  it("después de un rechazo, la próxima llamada arranca otra corrida", async () => {
    const openClient = vi.fn(async () => fakeMailClient([]));
    const create = vi.spyOn(MailSyncRunModel, "create").mockRejectedValueOnce(new Error("Mongo caído"));
    await expect(runMailSync(USER_ID, "gmail", openClient, "manual")).rejects.toThrow("Mongo caído");
    create.mockRestore();
    const run = await runMailSync(USER_ID, "gmail", openClient, "manual");
    expect(run.status).toBe("ok");
    expect(openClient).toHaveBeenCalledTimes(2);
  });
});
