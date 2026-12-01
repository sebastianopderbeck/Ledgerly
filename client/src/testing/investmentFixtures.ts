import type { ManualAssetDTO } from "@ledgerly/shared";

export const BONOS: ManualAssetDTO = {
  id: "a-bonos", nombre: "Bonos", tipo: "inversion", moneda: "ARS", clase: "bonos",
  valuaciones: [{ fecha: "2026-01-01", monto: 1_000_000 }, { fecha: "2026-11-30", monto: 1_800_000 }],
  movimientos: [{ id: "m1", fecha: "2026-06-10", tipo: "aporte", monto: 500_000 }],
};

export const BINANCE: ManualAssetDTO = {
  id: "a-bin", nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto",
  valuaciones: [{ fecha: "2026-01-01", monto: 2000 }, { fecha: "2026-11-30", monto: 3000 }],
  movimientos: [],
};
