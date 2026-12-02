import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Types } from "mongoose";
import { tradingDtoSchema } from "@ledgerly/shared";
import { withDb } from "../../testing/withDb.js";
import { TEST_AUTH_CONFIG, withAuthedApi } from "../../testing/auth.js";
import { baseScenarioFiles, exportZip } from "../../testing/tradingFixtures.js";
import { createApp } from "../app.js";
import { TradingEntryModel } from "../../db/models.js";

withDb();
const app = createApp(TEST_AUTH_CONFIG);
const auth = withAuthedApi(app);

const importBaseScenario = async () => {
  await auth.api.post("/api/import").attach("file", exportZip(baseScenarioFiles()), "export.zip");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/trading", () => {
  it("responde 204 sin movimientos", async () => {
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(204);
  });

  it("resume el año con el escenario base", async () => {
    await importBaseScenario();
    const res = await auth.api.get("/api/trading?desde=2026-01-01&hasta=2026-12-31");
    expect(res.status).toBe(200);
    const dto = tradingDtoSchema.parse(res.body);
    expect(dto.resultado).toBe(-65);
    expect(dto.componentes.copy).toBe(200);
  });

  it("arranca en la primera fila USDT en hora de Argentina sin desde", async () => {
    await importBaseScenario();
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(200);
    expect(res.body.desde).toBe("2026-02-28");
  });

  it("recorta hasta a hoy en Argentina", async () => {
    await importBaseScenario();
    const res = await auth.api.get("/api/trading?hasta=2027-12-31");
    expect(res.body.hasta).toBe("2026-12-15");
  });

  it("rechaza una fecha inválida", async () => {
    const res = await auth.api.get("/api/trading?desde=2026-13-01");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Período inválido");
  });

  it("responde 204 si solo hay otros activos", async () => {
    await importBaseScenario();
    await TradingEntryModel.deleteMany({ userId: auth.userId, activo: "USDT" });
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(204);
  });

  it("no mezcla movimientos de otro usuario", async () => {
    await importBaseScenario();
    await TradingEntryModel.collection.updateMany({}, { $set: { userId: new Types.ObjectId() } });
    const res = await auth.api.get("/api/trading");
    expect(res.status).toBe(204);
  });
});
