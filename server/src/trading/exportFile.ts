import type { TradingAccount } from "@ledgerly/shared";
import { IngestionError } from "../ingestion/errors.js";
import { parseCsv } from "./csv.js";
import type { ParsedExportFile, ParsedRow } from "./types.js";
import { isValidTimeZone, wallTimeToUtc } from "./zonedTime.js";

export const EXPORT_FILE_NAMES: Record<TradingAccount, string> = {
  fund: "Fund_Account.csv",
  wealth: "Wealth_Account.csv",
  spot: "Spot_Account.csv",
  perp_usdt: "USDⓢ_M_Perpetual_Futures.csv",
  standard: "Standard_Futures.csv",
  perp_coin: "Coin_M_Perpetual_Futures.csv",
};

const TIME_COLUMN = /^Time\((.*)\)$/;

const unrecognized = (nombre: string) => new IngestionError(`No reconozco este CSV del exchange: ${nombre}`);

const futuresAccount = (nombre: string): TradingAccount => {
  if (/Coin_M/i.test(nombre)) return "perp_coin";
  if (/Standard/i.test(nombre)) return "standard";
  return "perp_usdt";
};

const detectAccount = (nombre: string, header: string[]): TradingAccount | null => {
  const has = (column: string) => header.includes(column);
  if (has("UID") && has("asset_name")) return has("asset_lock_amount") ? "wealth" : "fund";
  if (has("Assets") && has("Futures") && has("Details")) return futuresAccount(nombre);
  if (has("Assets") && has("newAvailableAmount") && !has("Details")) return "spot";
  return null;
};

const pick = (header: string[], ...names: string[]): number => header.findIndex((column) => names.includes(column));

export const parseExportFile = (nombre: string, text: string): ParsedExportFile => {
  const [header, ...dataRows] = parseCsv(text);
  if (!header) throw unrecognized(nombre);
  const cuenta = detectAccount(nombre, header);
  const timeIndex = header.findIndex((column) => TIME_COLUMN.test(column));
  if (!cuenta || timeIndex < 0) throw unrecognized(nombre);

  const timeZone = TIME_COLUMN.exec(header[timeIndex])?.[1] ?? "";
  if (!isValidTimeZone(timeZone)) {
    throw new IngestionError(`El export trae una zona horaria que no conozco: ${timeZone}`);
  }

  const at = {
    tipo: pick(header, "type"),
    detalle: pick(header, "Details", "remark"),
    monto: pick(header, "amount", "Amount"),
    saldo: pick(header, "new_available_amount", "newAvailableAmount"),
    activo: pick(header, "asset_name", "Assets"),
    simbolo: pick(header, "Futures"),
    uid: pick(header, "UID"),
  };
  const cell = (row: string[], index: number): string => (index < 0 ? "" : (row[index] ?? ""));

  const unreadable = () => new IngestionError(`El export tiene una fila que no puedo leer en ${nombre}`);

  const filas = dataRows.map((row, posicion): ParsedRow => {
    const saldoText = cell(row, at.saldo);
    const simbolo = cell(row, at.simbolo);
    const uid = cell(row, at.uid);
    const fecha = wallTimeToUtc(cell(row, timeIndex), timeZone);
    const monto = Number(cell(row, at.monto));
    const saldo = saldoText === "" ? null : Number(saldoText);
    if (Number.isNaN(fecha.getTime()) || !Number.isFinite(monto) || (saldo !== null && !Number.isFinite(saldo))) {
      throw unreadable();
    }
    return {
      fecha,
      tipo: cell(row, at.tipo),
      detalle: cell(row, at.detalle),
      monto,
      saldo,
      activo: cell(row, at.activo),
      simbolo: simbolo === "" ? null : simbolo,
      uid: uid === "" ? null : uid,
      posicion,
    };
  });

  return { nombre, cuenta, filas };
};
