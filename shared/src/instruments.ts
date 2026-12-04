import type { AssetInstrumentDTO, ManualAssetDTO } from "./dtos.js";

export type InstrumentAsset = ManualAssetDTO & { instrumento: AssetInstrumentDTO };

const OVERSOLD_TOLERANCE = 1e-9;

export const isInstrumentAsset = (asset: ManualAssetDTO): asset is InstrumentAsset => asset.instrumento !== null;

const signedQuantity = ({ tipo, cantidad }: InstrumentAsset["movimientos"][number]): number => {
  const quantity = cantidad ?? 0;
  return tipo === "aporte" ? quantity : -quantity;
};

export const holdingOn = ({ instrumento, movimientos }: InstrumentAsset, fecha: string): number => {
  const initial = fecha >= instrumento.desde ? instrumento.cantidadInicial : 0;
  return movimientos
    .filter((movement) => movement.fecha <= fecha)
    .reduce((total, movement) => total + signedQuantity(movement), initial);
};

export const firstOversold = (asset: InstrumentAsset): string | null => {
  const dates = [...new Set(asset.movimientos.map(({ fecha }) => fecha))].sort();
  return dates.find((fecha) => holdingOn(asset, fecha) < -OVERSOLD_TOLERANCE) ?? null;
};
