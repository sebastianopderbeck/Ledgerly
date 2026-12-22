import { z } from "zod";
import { instrumentSourceSchema, investmentClassSchema, isoDateSchema, tickerSchema } from "./dtos.js";
import { currencySchema } from "./schemas.js";

export const NO_CLASS = "otra";

const percentSchema = z.number().finite().nullable();

const timeSchema = z.string().regex(/^\d{2}:\d{2}$/);

export const investmentSummaryAssetSchema = z.object({
  ticker: tickerSchema,
  clase: investmentClassSchema.nullable(),
  fuente: instrumentSourceSchema,
  moneda: currencySchema,
  precio: z.object({
    fecha: isoDateSchema,
    hora: timeSchema.nullable(),
    viejo: z.boolean(),
  }).strict(),
  variacion: z.object({ dia: percentSchema, semana: percentSchema, mes: percentSchema }).strict(),
  hoyVa: z.object({ porcentaje: z.number().finite(), hora: timeSchema }).strict().nullable(),
  desdeLaCompra: z.object({ ars: percentSchema, usd: percentSchema }).strict(),
}).strict();

export const investmentSummarySchema = z.object({
  tipo: z.literal("inversiones"),
  dia: isoDateSchema,
  generado: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/),
  rueda: z.object({ hoy: z.enum(["si", "no", "sin-confirmar"]), ultima: isoDateSchema }).strict(),
  activos: z.array(investmentSummaryAssetSchema),
  sinTicker: z.array(z.union([investmentClassSchema, z.literal(NO_CLASS)])),
  sinPrecio: z.array(tickerSchema),
  control: z.string().regex(/^[0-9a-f]{12}$/),
}).strict();

export type InvestmentSummaryAsset = z.infer<typeof investmentSummaryAssetSchema>;
export type InvestmentSummary = z.infer<typeof investmentSummarySchema>;
