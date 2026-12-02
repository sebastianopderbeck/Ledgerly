import type { ParsedRow } from "./types.js";

const BALANCE_TOLERANCE = 1e-6;

const isClose = (a: number, b: number): boolean =>
  Math.abs(a - b) < BALANCE_TOLERANCE;

const groupKey = (fila: ParsedRow): string =>
  `${fila.activo}|${Math.floor(fila.fecha.getTime() / 1000)}`;

const byOldestFirst = (a: number, b: number, filas: ParsedRow[]): number =>
  filas[b].posicion - filas[a].posicion;

const findCandidates = (
  pending: number[],
  filas: ParsedRow[],
  current: number | null,
): number[] => {
  if (current !== null) {
    return pending.filter((index) => {
      const { saldo, monto } = filas[index];
      return saldo !== null && isClose(saldo - monto, current);
    });
  }
  return pending.filter((index) => {
    const { saldo, monto } = filas[index];
    if (saldo === null) return true;
    const start = saldo - monto;
    return !pending.some((other) => {
      const otherSaldo = filas[other].saldo;
      return (
        other !== index && otherSaldo !== null && isClose(start, otherSaldo)
      );
    });
  });
};

const chainOrder = (
  group: number[],
  filas: ParsedRow[],
  previousBalance: number | null,
): number[] | null => {
  const ordered: number[] = [];
  let pending = [...group];
  let current = previousBalance;
  while (pending.length > 0) {
    const candidates = findCandidates(pending, filas, current);
    if (candidates.length !== 1) return null;
    const [next] = candidates;
    ordered.push(next);
    pending = pending.filter((index) => index !== next);
    current = filas[next].saldo;
    if (current === null) return null;
  }
  return ordered;
};

export const orderSameSecond = (filas: ParsedRow[]): number[] => {
  const result = new Array<number>(filas.length).fill(0);
  const byAsset = new Map<string, number[]>();
  filas.forEach((fila, index) => {
    byAsset.set(fila.activo, [...(byAsset.get(fila.activo) ?? []), index]);
  });

  byAsset.forEach((assetRows) => {
    const groups = new Map<string, number[]>();
    assetRows.forEach((index) => {
      const key = groupKey(filas[index]);
      groups.set(key, [...(groups.get(key) ?? []), index]);
    });
    const chronological = [...groups.values()]
      .map((group) => [...group].sort((a, b) => byOldestFirst(a, b, filas)))
      .sort((a, b) => filas[b[0]].posicion - filas[a[0]].posicion);

    let previousBalance: number | null = null;
    chronological.forEach((group) => {
      const ordered = chainOrder(group, filas, previousBalance) ?? group;
      ordered.forEach((index, position) => {
        result[index] = position;
      });
      previousBalance = filas[ordered[ordered.length - 1]].saldo;
    });
  });

  return result;
};
