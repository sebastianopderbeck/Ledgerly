import mongoose from "mongoose";
import { describe, expect, it, vi } from "vitest";
import { TradingEntryModel, TradingImportModel } from "../db/models.js";
import { IngestionError } from "../ingestion/errors.js";
import { baseScenarioFiles, exportZip, fundCsv, headerOnlyCsv } from "../testing/tradingFixtures.js";
import { withDb } from "../testing/withDb.js";
import { EXPORT_FILE_NAMES } from "./exportFile.js";
import { importTradingExport } from "./importTradingExport.js";
import type { UploadedFile } from "./zipFiles.js";

withDb();

const userId = new mongoose.Types.ObjectId();
const otherUserId = new mongoose.Types.ObjectId();

const csvUploads = (files: Record<string, string>): UploadedFile[] =>
  Object.entries(files).map(([name, text]) => ({ name, data: Buffer.from(text) }));

const zipUpload = (files: Record<string, string>): UploadedFile[] => [
  { name: "export.zip", data: exportZip(files) },
];

const without = (files: Record<string, string>, name: string): Record<string, string> => {
  const { [name]: _removed, ...rest } = files;
  return rest;
};

const importError = async (promise: Promise<unknown>): Promise<string> => {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(IngestionError);
  return (error as IngestionError).message;
};

describe("importTradingExport", () => {
  it("importa el escenario base desde un zip", async () => {
    const result = await importTradingExport({ userId, files: zipUpload(baseScenarioFiles()) });
    expect(result).toEqual({
      kind: "trading",
      status: "imported",
      nuevos: 22,
      repetidos: 0,
      ignorados: 3,
      cuentas: ["fund", "wealth", "spot", "perp_usdt", "standard", "perp_coin"],
      desde: "2026-02-01",
      hasta: "2026-06-11",
    });
    const imports = await TradingImportModel.find({ userId });
    expect(imports).toHaveLength(1);
    expect(imports[0]).toMatchObject({ uid: "90000001", fileName: "export.zip", nuevos: 22, repetidos: 0, ignorados: 3 });
    expect(await TradingEntryModel.countDocuments({ userId })).toBe(22);
  });

  it("guarda las dos filas VST idénticas", async () => {
    await importTradingExport({ userId, files: zipUpload(baseScenarioFiles()) });
    const vst = await TradingEntryModel.find({ userId, activo: "VST", tipo: "From application" });
    expect(vst).toHaveLength(2);
  });

  it("los seis CSV sueltos dan lo mismo", async () => {
    const result = await importTradingExport({ userId, files: csvUploads(baseScenarioFiles()) });
    expect(result).toMatchObject({ status: "imported", nuevos: 22, ignorados: 3, desde: "2026-02-01", hasta: "2026-06-11" });
    expect(await TradingImportModel.countDocuments({ userId })).toBe(1);
  });

  it("reimportar el mismo zip da duplicate sin crear nada", async () => {
    await importTradingExport({ userId, files: zipUpload(baseScenarioFiles()) });
    const result = await importTradingExport({ userId, files: zipUpload(baseScenarioFiles()) });
    expect(result).toMatchObject({ status: "duplicate", nuevos: 0, repetidos: 22 });
    expect(await TradingImportModel.countDocuments({ userId })).toBe(1);
    expect(await TradingEntryModel.countDocuments({ userId })).toBe(22);
  });

  it("un export que se superpone suma solo la fila nueva", async () => {
    await importTradingExport({ userId, files: zipUpload(baseScenarioFiles()) });
    const files = baseScenarioFiles();
    const extra = fundCsv([{ time: "2026-07-01 10:00:00", type: "Deposit", amount: 50, saldo: 50 }]).split("\r\n")[1];
    files[EXPORT_FILE_NAMES.fund] = files[EXPORT_FILE_NAMES.fund].replace("\r\n", `\r\n${extra}\r\n`);
    const result = await importTradingExport({ userId, files: zipUpload(files) });
    expect(result).toMatchObject({ status: "imported", nuevos: 1, repetidos: 22 });
    expect(await TradingImportModel.countDocuments({ userId })).toBe(2);
    expect(await TradingEntryModel.countDocuments({ userId, activo: "VST", tipo: "From application" })).toBe(2);
  });

  it("pide el Fund_Account.csv", async () => {
    const files = without(baseScenarioFiles(), EXPORT_FILE_NAMES.fund);
    expect(await importError(importTradingExport({ userId, files: csvUploads(files) }))).toBe(
      "Falta Fund_Account.csv: subí el export completo (el zip o todos los CSV juntos)",
    );
  });

  it("pide los futuros USDT-M", async () => {
    const files = without(baseScenarioFiles(), EXPORT_FILE_NAMES.perp_usdt);
    expect(await importError(importTradingExport({ userId, files: csvUploads(files) }))).toBe(
      "Falta USDⓢ_M_Perpetual_Futures.csv: subí el export completo (el zip o todos los CSV juntos)",
    );
  });

  it("rechaza dos archivos de la misma cuenta", async () => {
    const files = [
      ...csvUploads(baseScenarioFiles()),
      { name: "Fund_Account (1).csv", data: Buffer.from(baseScenarioFiles()[EXPORT_FILE_NAMES.fund]) },
    ];
    expect(await importError(importTradingExport({ userId, files }))).toBe(
      "El export tiene dos archivos de Fund_Account.csv",
    );
  });

  it("rechaza un export de otra cuenta del exchange", async () => {
    await importTradingExport({ userId, files: csvUploads(baseScenarioFiles()) });
    const files = {
      ...baseScenarioFiles(),
      [EXPORT_FILE_NAMES.fund]: fundCsv([{ time: "2026-08-01 10:00:00", type: "Deposit", amount: 5, saldo: 5, uid: "90000002" }]),
    };
    expect(await importError(importTradingExport({ userId, files: csvUploads(files) }))).toBe(
      "Este export es de otra cuenta del exchange: Ledgerly guarda una sola cuenta por usuario",
    );
  });

  it("acepta sin chequear cuando Fund y Wealth vienen vacíos", async () => {
    await importTradingExport({ userId, files: csvUploads(baseScenarioFiles()) });
    const files = { ...baseScenarioFiles(), [EXPORT_FILE_NAMES.fund]: headerOnlyCsv("fund") };
    const result = await importTradingExport({ userId, files: csvUploads(files) });
    expect(result.nuevos).toBe(0);
  });

  it("rechaza un export sin movimientos", async () => {
    const files = Object.fromEntries(
      Object.keys(baseScenarioFiles()).map((name) => {
        const cuenta = (Object.keys(EXPORT_FILE_NAMES) as (keyof typeof EXPORT_FILE_NAMES)[]).find(
          (key) => EXPORT_FILE_NAMES[key] === name,
        )!;
        return [name, headerOnlyCsv(cuenta)];
      }),
    );
    expect(await importError(importTradingExport({ userId, files: csvUploads(files) }))).toBe(
      "El export no tiene movimientos",
    );
  });

  it("guarda el orden del grupo de 2026-05-01 según la cadena de saldos", async () => {
    await importTradingExport({ userId, files: csvUploads(baseScenarioFiles()) });
    const group = await TradingEntryModel.find({ userId, cuenta: "fund", fecha: new Date("2026-05-01T01:01:00.000Z") });
    const ordenPorTipo = Object.fromEntries(group.map((entry) => [entry.tipo, entry.orden]));
    expect(ordenPorTipo).toEqual({ "Transfer in": 0, Withdraw: 1 });
  });

  it("las filas de otro usuario no cuentan como repetidas", async () => {
    await importTradingExport({ userId: otherUserId, files: csvUploads(baseScenarioFiles()) });
    const result = await importTradingExport({ userId, files: csvUploads(baseScenarioFiles()) });
    expect(result).toMatchObject({ status: "imported", nuevos: 22, repetidos: 0 });
  });

  it("importa una fila con el tipo vacío como desconocida", async () => {
    const files = {
      ...baseScenarioFiles(),
      [EXPORT_FILE_NAMES.fund]: fundCsv([{ time: "2026-07-01 10:00:00", type: "", amount: 50, saldo: 50 }]),
    };
    const result = await importTradingExport({ userId, files: csvUploads(files) });
    expect(result.status).toBe("imported");
    const entry = await TradingEntryModel.findOne({ userId, cuenta: "fund", tipo: "" });
    expect(entry?.categoria).toBe("desconocido");
  });

  it("si falla guardar los movimientos no deja el import a medias", async () => {
    const insert = vi.spyOn(TradingEntryModel, "insertMany").mockRejectedValueOnce(new Error("falló"));
    await expect(importTradingExport({ userId, files: csvUploads(baseScenarioFiles()) })).rejects.toThrow("falló");
    insert.mockRestore();
    expect(await TradingImportModel.countDocuments({ userId })).toBe(0);
    expect(await TradingEntryModel.countDocuments({ userId })).toBe(0);
  });
});
