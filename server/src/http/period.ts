import { isoDateSchema } from "@ledgerly/shared";
import { HttpError } from "./errors.js";

const INVALID_PERIOD = "Período inválido";

export const periodParam = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  const parsed = isoDateSchema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, INVALID_PERIOD);
  return parsed.data;
};

export const earliest = (a: string, b: string): string => (a < b ? a : b);
