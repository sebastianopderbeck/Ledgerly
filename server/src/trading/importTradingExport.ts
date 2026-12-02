import type { TradingAccount, TradingImportResultDTO } from "@ledgerly/shared";
import type { Types } from "mongoose";
import { TradingEntryModel, TradingImportModel } from "../db/models.js";
import { IngestionError } from "../ingestion/errors.js";
import { orderSameSecond } from "./chronology.js";
import { classifyRow } from "./classify.js";
import { EXPORT_FILE_NAMES, parseExportFile } from "./exportFile.js";
import { fingerprintRows } from "./fingerprint.js";
import type { ParsedExportFile } from "./types.js";
import { argentinaDate } from "./zonedTime.js";
import { expandUploads, type UploadedFile } from "./zipFiles.js";

const ACCOUNTS = Object.keys(EXPORT_FILE_NAMES) as TradingAccount[];
const REQUIRED_ACCOUNTS: TradingAccount[] = ["fund", "perp_usdt"];
const COUNTED_ASSET = "USDT";

type ImportRow = {
  cuenta: TradingAccount;
  fecha: Date;
  orden: number;
  tipo: string;
  detalle: string;
  monto: number;
  saldo: number | null;
  activo: string;
  simbolo: string | null;
  categoria: ReturnType<typeof classifyRow>;
  fingerprint: string;
};

const groupAccounts = (parsed: ParsedExportFile[]): Map<TradingAccount, ParsedExportFile> => {
  const byAccount = new Map<TradingAccount, ParsedExportFile>();
  parsed.forEach((file) => {
    if (byAccount.has(file.cuenta)) {
      throw new IngestionError(`El export tiene dos archivos de ${EXPORT_FILE_NAMES[file.cuenta]}`);
    }
    byAccount.set(file.cuenta, file);
  });
  REQUIRED_ACCOUNTS.forEach((cuenta) => {
    if (!byAccount.has(cuenta)) {
      throw new IngestionError(
        `Falta ${EXPORT_FILE_NAMES[cuenta]}: subí el export completo (el zip o todos los CSV juntos)`,
      );
    }
  });
  return byAccount;
};

const findUid = (byAccount: Map<TradingAccount, ParsedExportFile>): string | null => {
  const uids = (["fund", "wealth"] as TradingAccount[]).map(
    (cuenta) => byAccount.get(cuenta)?.filas.find((fila) => fila.uid !== null)?.uid ?? null,
  );
  return uids.find((uid) => uid !== null) ?? null;
};

const toImportRows = (file: ParsedExportFile): ImportRow[] => {
  const ordenes = orderSameSecond(file.filas);
  const fingerprints = fingerprintRows(file.cuenta, file.filas);
  return file.filas.map((fila, index) => ({
    cuenta: file.cuenta,
    fecha: fila.fecha,
    orden: ordenes[index],
    tipo: fila.tipo,
    detalle: fila.detalle,
    monto: fila.monto,
    saldo: fila.saldo,
    activo: fila.activo,
    simbolo: fila.simbolo,
    categoria: classifyRow(file.cuenta, fila.tipo),
    fingerprint: fingerprints[index],
  }));
};

const exportFileName = (files: UploadedFile[]): string => {
  const zip = files.find((file) => /\.zip$/i.test(file.name));
  if (zip) return zip.name;
  const [first] = files;
  const segments = first.name.split("/");
  return segments.length > 1 ? segments[segments.length - 2] : first.name;
};

const assertSameExchangeAccount = async (userId: Types.ObjectId, uid: string | null): Promise<void> => {
  if (uid === null) return;
  const known = await TradingImportModel.findOne({ userId, uid: { $ne: null } });
  if (known && known.uid !== uid) {
    throw new IngestionError(
      "Este export es de otra cuenta del exchange: Ledgerly guarda una sola cuenta por usuario",
    );
  }
};

export const importTradingExport = async ({
  userId,
  files,
}: {
  userId: Types.ObjectId;
  files: UploadedFile[];
}): Promise<TradingImportResultDTO> => {
  const parsed = expandUploads(files).map((file) => parseExportFile(file.name, file.data.toString("utf8")));
  const byAccount = groupAccounts(parsed);
  const uid = findUid(byAccount);
  await assertSameExchangeAccount(userId, uid);

  const rows = [...byAccount.values()].flatMap(toImportRows);
  if (rows.length === 0) throw new IngestionError("El export no tiene movimientos");

  const existing = new Set(
    (
      await TradingEntryModel.find({ userId, fingerprint: { $in: rows.map((row) => row.fingerprint) } })
        .select("fingerprint")
        .lean()
    ).map((entry) => entry.fingerprint),
  );
  const fresh = rows.filter((row) => !existing.has(row.fingerprint));

  const times = rows.map((row) => row.fecha.getTime());
  const desde = argentinaDate(new Date(times.reduce((min, time) => Math.min(min, time))));
  const hasta = argentinaDate(new Date(times.reduce((max, time) => Math.max(max, time))));
  const repetidos = rows.length - fresh.length;
  const ignorados = rows.filter((row) => row.activo !== COUNTED_ASSET).length;

  if (fresh.length > 0) {
    const created = await TradingImportModel.create({
      userId,
      uid,
      fileName: exportFileName(files),
      desde,
      hasta,
      nuevos: fresh.length,
      repetidos,
      ignorados,
    });
    try {
      await TradingEntryModel.insertMany(fresh.map((row) => ({ ...row, userId, importId: created._id })));
    } catch (error) {
      await TradingEntryModel.deleteMany({ userId, importId: created._id });
      await TradingImportModel.deleteOne({ _id: created._id, userId });
      throw error;
    }
  }

  return {
    kind: "trading",
    status: fresh.length === 0 ? "duplicate" : "imported",
    nuevos: fresh.length,
    repetidos,
    ignorados,
    cuentas: ACCOUNTS.filter((cuenta) => byAccount.has(cuenta)),
    desde,
    hasta,
  };
};
