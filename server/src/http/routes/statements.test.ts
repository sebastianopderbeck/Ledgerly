import { describe, it, expect, vi, beforeEach } from "vitest";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE, type ParsedStatement } from "@ledgerly/shared";

vi.mock("../../ingestion/parseStatement.js", () => ({ parseStatement: vi.fn() }));
import { parseStatement } from "../../ingestion/parseStatement.js";
import { createApp } from "../app.js";
import { NoTextError } from "../../ingestion/errors.js";
import { StatementModel, TransactionModel } from "../../db/models.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);
const mocked = vi.mocked(parseStatement);

const parsed: ParsedStatement = {
  header: { issuer: "visa_signature", cardLabel: "Visa ****1234", last4: "1234",
    closingDate: "2026-07-02", dueDate: "2026-07-13",
    totals: { totalConsumos: { ars: 3700, usd: 50 }, saldoActual: { ars: 3910, usd: 50 },
      pagoMinimo: { ars: 500, usd: 0 }, saldoAnterior: { ars: 1000, usd: 10 } } },
  rows: [{ date: "2026-06-10", descriptionRaw: "COMERCIO UNO", merchant: "COMERCIO UNO", amount: 2500,
    currency: "ARS", direction: "debit", type: "purchase", isInstallment: false,
    installmentCurrent: null, installmentTotal: null, comprobante: "111111" }],
};

beforeEach(() => {
  mocked.mockResolvedValue({ statement: parsed, reconciliation: { ok: true, entries: [] },
    meta: { producer: null, creator: null, pageCount: 2, encrypted: false } });
});

describe("POST /api/statements", () => {
  it("importa un PDF y devuelve 201", async () => {
    const res = await auth.api.post("/api/statements").attach("file", Buffer.from("pdf"), "r.pdf");
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("imported");
    expect(res.body.statement.cardLabel).toBe("Visa ****1234");
    expect(res.body.transactionCount).toBe(1);
  });

  it("guarda el resumen con el userId de la sesión", async () => {
    const res = await auth.api.post("/api/statements").attach("file", Buffer.from("pdf"), "r.pdf");
    const stored = await StatementModel.findOne({ _id: res.body.statement.id, userId: auth.userId });
    expect(stored).not.toBeNull();
    expect(await TransactionModel.countDocuments({ statementId: stored?._id, userId: auth.userId })).toBe(res.body.transactionCount);
  });

  it("reimportar devuelve 200 duplicate", async () => {
    await auth.api.post("/api/statements").attach("file", Buffer.from("pdf"), "r.pdf");
    const res = await auth.api.post("/api/statements").attach("file", Buffer.from("pdf"), "r.pdf");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("duplicate");
  });

  it("más de un archivo → 400 con el límite en singular", async () => {
    const res = await auth.api.post("/api/statements")
      .attach("file", Buffer.from("pdf"), "a.pdf")
      .attach("file", Buffer.from("pdf"), "b.pdf");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Subí un solo archivo");
  });

  it("error de parseo → 422", async () => {
    mocked.mockRejectedValueOnce(new NoTextError());
    const res = await auth.api.post("/api/statements").attach("file", Buffer.from("x"), "x.pdf");
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/texto/i);
  });

  it("sin archivo → 400", async () => {
    const res = await auth.api.post("/api/statements");
    expect(res.status).toBe(400);
  });

  it("un archivo de más de 4 MB → 413", async () => {
    const res = await auth.api.post("/api/statements").attach("file", Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0x20), "r.pdf");
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: UPLOAD_TOO_LARGE });
  });
});

describe("GET/DELETE /api/statements", () => {
  it("lista y borra", async () => {
    await auth.api.post("/api/statements").attach("file", Buffer.from("pdf"), "r.pdf");
    const list = await auth.api.get("/api/statements");
    expect(list.body).toHaveLength(1);
    const id = list.body[0].id;

    const one = await auth.api.get(`/api/statements/${id}`);
    expect(one.body.transactions).toHaveLength(1);

    const del = await auth.api.delete(`/api/statements/${id}`);
    expect(del.status).toBe(204);
    expect((await auth.api.get("/api/statements")).body).toHaveLength(0);
  });
});
