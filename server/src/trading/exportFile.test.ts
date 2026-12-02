import { describe, expect, it } from "vitest";
import { IngestionError } from "../ingestion/errors.js";
import { baseScenarioFiles, fundCsv, headerOnlyCsv } from "../testing/tradingFixtures.js";
import { EXPORT_FILE_NAMES, parseExportFile } from "./exportFile.js";

const parseBase = (nombre: string) => parseExportFile(nombre, baseScenarioFiles()[nombre]);

describe("parseExportFile", () => {
  it("reconoce las seis cuentas por encabezado y nombre", () => {
    const files = baseScenarioFiles();
    const cuentas = Object.entries(files).map(([nombre, text]) => parseExportFile(nombre, text).cuenta);
    expect(cuentas.sort()).toEqual(["fund", "perp_coin", "perp_usdt", "spot", "standard", "wealth"]);
    expect(parseExportFile("Coin_M_Perpetual_Futures.csv", files[EXPORT_FILE_NAMES.perp_coin]).cuenta).toBe("perp_coin");
    expect(parseExportFile("Standard_Futures.csv", files[EXPORT_FILE_NAMES.standard]).cuenta).toBe("standard");
    expect(parseExportFile("USD_M_Perpetual_Futures.csv", files[EXPORT_FILE_NAMES.perp_usdt]).cuenta).toBe("perp_usdt");
  });

  it("lee la primera fila de Fund como la más nueva", () => {
    const fund = parseBase(EXPORT_FILE_NAMES.fund);
    expect(fund.filas).toHaveLength(11);
    expect(fund.filas[0]).toMatchObject({
      posicion: 0,
      uid: "90000001",
      activo: "USDT",
      saldo: 0,
      simbolo: null,
      tipo: "Withdraw",
    });
    expect(fund.filas[0].fecha.toISOString()).toBe("2026-06-12T01:00:00.000Z");
  });

  it("escribe Transfer in antes que Withdraw en el grupo del 2026-05-01", () => {
    const tipos = parseBase(EXPORT_FILE_NAMES.fund)
      .filas.filter((fila) => fila.fecha.toISOString() === "2026-05-01T01:01:00.000Z")
      .map((fila) => fila.tipo);
    expect(tipos).toEqual(["Transfer in", "Withdraw"]);
  });

  it("lee los futuros con símbolo, detalle y fecha en UTC", () => {
    const perp = parseBase(EXPORT_FILE_NAMES.perp_usdt);
    const cierre = perp.filas.find((fila) => fila.tipo === "Realized PnL" && fila.simbolo === "BTC-USDT");
    expect(cierre).toMatchObject({ simbolo: "BTC-USDT", detalle: "Close Long", monto: 50, saldo: 547, uid: null });
    expect(cierre?.fecha.toISOString()).toBe("2026-06-03T00:00:00.000Z");
  });

  it("un archivo solo con encabezado no tiene filas", () => {
    expect(parseBase(EXPORT_FILE_NAMES.spot).filas).toEqual([]);
    expect(parseExportFile("Wealth_Account.csv", headerOnlyCsv("wealth")).filas).toEqual([]);
  });

  it("lee el saldo vacío como null y conserva los saltos de línea del remark", () => {
    const text = fundCsv([{ time: "2026-03-01 10:00:00", type: "Deposit", amount: 5, saldo: 5, remark: "a\nb" }]).replace(
      ",5,5,",
      ",5,,",
    );
    const [fila] = parseExportFile("Fund_Account.csv", text).filas;
    expect(fila.saldo).toBeNull();
    expect(fila.detalle).toBe("a\nb");
  });

  it("rechaza un CSV que no reconoce", () => {
    expect(() => parseExportFile("otro.csv", "col1,col2\n1,2")).toThrowError(
      new IngestionError("No reconozco este CSV del exchange: otro.csv"),
    );
  });

  it("rechaza una zona horaria desconocida", () => {
    const text = fundCsv([], "Marte/Base");
    expect(() => parseExportFile("Fund_Account.csv", text)).toThrowError(
      new IngestionError("El export trae una zona horaria que no conozco: Marte/Base"),
    );
  });

  it.each([
    ["una hora inválida", "2026-13-45 99:00:00", "5", "5"],
    ["un monto que no es número", "2026-03-01 10:00:00", "abc", "5"],
    ["un saldo que no es número", "2026-03-01 10:00:00", "5", "xyz"],
  ])("rechaza una fila con %s", (_caso, time, amount, saldo) => {
    const text = fundCsv([{ time, type: "Deposit", amount: 1, saldo: 1 }])
      .replace(`,1,1,USDT,${time}`, `,${amount},${saldo},USDT,${time}`);
    expect(() => parseExportFile("Fund_Account.csv", text)).toThrowError(
      new IngestionError("El export tiene una fila que no puedo leer en Fund_Account.csv"),
    );
  });
});
