import { z } from "zod";
import { instrumentSourceSchema, investmentClassSchema, isoDateSchema, tickerSchema } from "./dtos.js";
import { currencySchema } from "./schemas.js";

export const NO_CLASS = "otra";

const percentSchema = z.number().finite().nullable();

export const investmentSummaryAssetSchema = z.object({
  ticker: tickerSchema,
  clase: investmentClassSchema.nullable(),
  fuente: instrumentSourceSchema,
  moneda: currencySchema,
  precio: z.object({
    fecha: isoDateSchema,
    hora: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
    esCierre: z.boolean(),
    viejo: z.boolean(),
  }).strict(),
  variacion: z.object({ dia: percentSchema, semana: percentSchema, mes: percentSchema }).strict(),
  desdeLaCompra: z.object({ ars: percentSchema, usd: percentSchema }).strict(),
}).strict();

export const investmentSummarySchema = z.object({
  tipo: z.literal("inversiones"),
  dia: isoDateSchema,
  generado: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/),
  rueda: z.enum(["si", "no", "sin-confirmar"]),
  activos: z.array(investmentSummaryAssetSchema),
  sinTicker: z.array(z.union([investmentClassSchema, z.literal(NO_CLASS)])),
  sinPrecio: z.array(tickerSchema),
  control: z.string().regex(/^[0-9a-f]{12}$/),
}).strict();

export type InvestmentSummaryAsset = z.infer<typeof investmentSummaryAssetSchema>;
export type InvestmentSummary = z.infer<typeof investmentSummarySchema>;
