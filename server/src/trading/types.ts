import type { TradingAccount } from "@ledgerly/shared";

export type ParsedRow = {
  fecha: Date;
  tipo: string;
  detalle: string;
  monto: number;
  saldo: number | null;
  activo: string;
  simbolo: string | null;
  uid: string | null;
  posicion: number;
};

export type ParsedExportFile = {
  nombre: string;
  cuenta: TradingAccount;
  filas: ParsedRow[];
};

export type TradingCategory =
  | "deposito"
  | "retiro"
  | "trade"
  | "comision"
  | "funding"
  | "regalo"
  | "interno"
  | "desconocido";
