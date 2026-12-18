import type { HydratedDocument, Types } from "mongoose";
import { isInstrumentAsset } from "@ledgerly/shared";
import type { InstrumentAsset, InstrumentRefreshCount, InstrumentSource } from "@ledgerly/shared";
import { ManualAssetModel, MacroSeriesModel } from "../db/models.js";
import { ALL_USERS } from "../db/userScoped.js";
import type { ManualAssetDoc } from "../db/models.js";
import { toManualAssetDTO } from "../http/mappers.js";
import { fetchLivePrices, PriceSourceError } from "../fx/instrumentPrices.js";
import { closesFor } from "../fx/ownCloses.js";
import { createMepResolver, mepOnDates } from "../fx/mepOnDate.js";
import type { MepResolver } from "../fx/mepOnDate.js";
import { instrumentValuations, needsMep, valuationDates } from "../stats/instrumentValuations.js";
import type { DailyClose } from "../stats/instrumentValuations.js";

export interface RegenerationContext {
  hoy: string;
  history: (asset: InstrumentAsset) => Promise<DailyClose[]>;
  livePrice: (asset: InstrumentAsset) => Promise<number | null>;
  mep: MepResolver;
}

export interface RegenerationOptions {
  hoy: string;
  live: boolean;
  now?: Date;
}

const memoize = <T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> => {
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = load();
  cache.set(key, pending);
  return pending;
};

export async function createRegenerationContext({ hoy, live, now = new Date() }: RegenerationOptions): Promise<RegenerationContext> {
  const points = await MacroSeriesModel.find({ serie: "usd_mep" }).sort({ fecha: 1 }).lean();
  const mep = createMepResolver(points.map(({ fecha, valor }) => ({ fecha, valor })));
  const histories = new Map<string, Promise<DailyClose[]>>();
  const livePrices = new Map<InstrumentSource, Promise<Map<string, number>>>();

  const quote = async ({ instrumento }: InstrumentAsset): Promise<number | null> => {
    try {
      return (await memoize(livePrices, instrumento.fuente, () => fetchLivePrices(instrumento.fuente))).get(instrumento.ticker) ?? null;
    } catch {
      return null;
    }
  };

  const history = (asset: InstrumentAsset) => {
    const { instrumento } = asset;
    const scope = instrumento.fuente === "cripto" ? `:${instrumento.desde}` : "";
    return memoize(histories, `${instrumento.fuente}:${instrumento.ticker}${scope}`, () =>
      closesFor({
        fuente: instrumento.fuente,
        ticker: instrumento.ticker,
        desde: instrumento.desde,
        at: now,
        persist: true,
        livePrice: () => quote(asset),
      }),
    );
  };

  const livePrice = async (asset: InstrumentAsset): Promise<number | null> => (live ? quote(asset) : null);

  return { hoy, history, livePrice, mep };
}

export async function regenerateInstrumentAsset(
  doc: HydratedDocument<ManualAssetDoc>,
  context: RegenerationContext,
  { markPending }: { markPending: boolean },
): Promise<boolean> {
  const dto = toManualAssetDTO(doc);
  if (!isInstrumentAsset(dto) || !doc.instrumento) return false;

  try {
    const [cierres, precioActual] = await Promise.all([context.history(dto), context.livePrice(dto)]);
    const fechas = needsMep(dto) ? valuationDates(dto, context.hoy) : [];
    const mep = await mepOnDates(context.mep, fechas);
    const { valuaciones, ultimoPrecio } = instrumentValuations({ asset: dto, cierres, mep, hoy: context.hoy, precioActual });
    if (valuaciones.length > 0) {
      doc.valuaciones.splice(0, doc.valuaciones.length, ...valuaciones);
      doc.instrumento.ultimoPrecio = ultimoPrecio;
      doc.instrumento.pendiente = false;
      await doc.save();
      return true;
    }
  } catch (error) {
    if (!(error instanceof PriceSourceError)) console.error(`No se pudo regenerar el activo ${doc.id}`, error);
  }

  if (markPending) doc.instrumento.pendiente = true;
  await doc.save();
  return false;
}

export async function refreshInstrumentAssets(
  filter: { userId?: Types.ObjectId },
  options: RegenerationOptions,
): Promise<InstrumentRefreshCount> {
  const context = await createRegenerationContext(options);
  const docs = await ManualAssetModel.find({ userId: filter.userId ?? ALL_USERS, instrumento: { $ne: null } });
  let updated = 0;
  let failed = 0;
  for (const doc of docs) {
    try {
      if (await regenerateInstrumentAsset(doc, context, { markPending: false })) updated += 1;
      else failed += 1;
    } catch (error) {
      console.error(`No se pudo actualizar el activo ${doc.id}`, error);
      failed += 1;
    }
  }
  return { updated, failed };
}
