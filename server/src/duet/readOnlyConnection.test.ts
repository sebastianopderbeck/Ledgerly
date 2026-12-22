import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("../fx/instrumentPrices.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../fx/instrumentPrices.js")>()),
  fetchInstrumentHistory: vi.fn().mockResolvedValue([{ fecha: "2026-12-01", cierre: 100 }, { fecha: "2026-12-21", cierre: 110 }]),
  fetchBymaQuotes: vi.fn().mockRejectedValue(new Error("sin red")),
}));
vi.mock("../fx/dollarRate.js", () => ({ fetchOficialRate: vi.fn(), fetchMepRate: vi.fn().mockResolvedValue(null) }));
vi.mock("./marketCalendar.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./marketCalendar.js")>()),
  fetchMarketHolidays: vi.fn().mockResolvedValue(null),
}));
import mongoose from "mongoose";
import type { MongoMemoryServer } from "mongodb-memory-server";
import { startTestDb } from "../testing/withDb.js";
import { InstrumentCloseModel, MacroSeriesModel, ManualAssetModel, UserModel } from "../db/models.js";
import { findOwnerId } from "../auth/owner.js";
import { loadInvestmentSummary } from "./loadInvestmentSummary.js";
import { connectReadOnly, READ_ONLY_OPTIONS } from "./readOnlyConnection.js";

const READ_COMMANDS = ["find"];
const OWNER = "owner@example.com";

let mongod: MongoMemoryServer;

const insertPortfolio = async (): Promise<void> => {
  const client = await new mongoose.mongo.MongoClient(mongod.getUri()).connect();
  const db = client.db("ledgerly");
  const userId = new mongoose.Types.ObjectId();
  await db.collection("users").insertOne({ _id: userId, email: OWNER });
  await db.collection("manualassets").insertOne({
    userId, nombre: "Prueba", tipo: "inversion", moneda: "ARS", clase: "acciones", valuaciones: [], movimientos: [],
    instrumento: { ticker: "GGAL", fuente: "acciones", cantidadInicial: 10, desde: "2026-12-01", ultimoPrecio: null, pendiente: false },
  });
  await client.close();
};

const collectionNames = async (): Promise<string[]> =>
  (await mongoose.connection.db!.listCollections().toArray()).map(({ name }) => name).sort();

beforeAll(async () => {
  mongod = await startTestDb();
  await insertPortfolio();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe("connectReadOnly", () => {
  it("no crea colecciones ni índices, y el resumen solo hace lecturas", async () => {
    await connectReadOnly(mongod.getUri());
    const models = [UserModel, ManualAssetModel, MacroSeriesModel, InstrumentCloseModel];
    await Promise.all(models.map((model) => model.init()));
    expect(await collectionNames()).toEqual(["manualassets", "users"]);
    expect(await ManualAssetModel.collection.indexes()).toHaveLength(1);
    await mongoose.disconnect();

    const commands: string[] = [];
    await mongoose.connect(mongod.getUri(), { ...READ_ONLY_OPTIONS, dbName: "ledgerly", monitorCommands: true });
    mongoose.connection.getClient().on("commandStarted", ({ commandName }) => commands.push(commandName));
    const ownerId = await findOwnerId(OWNER);
    const summary = await loadInvestmentSummary(ownerId!, new Date("2026-12-22T21:05:00Z"));
    expect(summary.activos.map(({ ticker }) => ticker)).toEqual(["GGAL"]);
    expect([...new Set(commands)]).toEqual(READ_COMMANDS);
  });
});
