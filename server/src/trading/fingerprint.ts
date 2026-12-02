import { createHash } from "node:crypto";
import type { TradingAccount } from "@ledgerly/shared";
import type { ParsedRow } from "./types.js";

const FIELD_SEPARATOR = "|";

const rowKey = (cuenta: TradingAccount, fila: ParsedRow): string[] => [
  cuenta,
  fila.fecha.toISOString(),
  fila.tipo,
  fila.detalle,
  String(fila.monto),
  String(fila.saldo),
  fila.activo,
  String(fila.simbolo),
];

export const fingerprintRows = (
  cuenta: TradingAccount,
  filas: ParsedRow[],
): string[] => {
  const apariciones = new Map<string, number>();
  return filas.map((fila) => {
    const clave = rowKey(cuenta, fila).join(FIELD_SEPARATOR);
    const aparicion = apariciones.get(clave) ?? 0;
    apariciones.set(clave, aparicion + 1);
    return createHash("sha256")
      .update([clave, aparicion].join(FIELD_SEPARATOR))
      .digest("hex");
  });
};
