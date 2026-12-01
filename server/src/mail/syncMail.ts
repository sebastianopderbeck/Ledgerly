import { Types } from "mongoose";
import type { ImportedFileKind, MailSource, MailSyncOutcome, MailSyncRunDTO, MailSyncTrigger } from "@ledgerly/shared";
import { MailAttachmentModel, MailSyncRunModel } from "../db/models.js";
import {
  CouponImageMismatchError, CouponImageTotalsError, IngestionError, InvalidAutoCouponError, InvalidCouponError, InvalidPayslipError,
  InvalidStatementDatesError, MissingPreviousCouponError, NoTransactionsError, OcrFailedError, OcrUnavailableError,
} from "../ingestion/errors.js";
import {
  importPdf as importPdfFile, MAX_PDF_BYTES, type ImportPdfInput, type ImportPdfOutcome,
} from "../import/importPdf.js";
import { importCouponImage } from "../import/importCouponImage.js";
import type { MailClient, MailMessage, MailPdfPart, OpenMailClient } from "./mailClient.js";
import { toMailSyncRunDTO } from "./mailMappers.js";

export const MAIL_LIST_LIMIT = 500;
export const MAIL_MAX_MESSAGES_PER_RUN = 50;
export const NO_PDF_PART_ID = "-";

const NO_PDF_FILE_NAME = "(sin PDF adjunto)";
const NO_PDF_DETAIL = "El mail no trae un PDF adjunto";
const TOO_BIG_DETAIL = "Supera el máximo de 15 MB";
const UNEXPECTED_ERROR = "Error inesperado";

export interface MailLedgerEntry {
  messageId: string;
  partId: string;
  outcome: MailSyncOutcome;
}

type ImportFile = (input: ImportPdfInput) => Promise<ImportPdfOutcome>;

export interface SyncMailDeps {
  userId: Types.ObjectId;
  source: MailSource;
  openClient: OpenMailClient;
  trigger: MailSyncTrigger;
  importPdf?: ImportFile;
  importImage?: ImportFile;
  maxMessages?: number;
  now?: () => Date;
}

interface PendingSelection {
  batch: string[];
  hasMore: boolean;
}

interface ImportErrorOutcome {
  outcome: "skipped" | "failed";
  detail: string;
  kind: ImportedFileKind | null;
}

interface PartResult {
  outcome: MailSyncOutcome;
  kind: ImportedFileKind | null;
  documentId: string | null;
  detail: string;
}

interface ScanContext {
  userId: Types.ObjectId;
  source: MailSource;
  runId: Types.ObjectId;
  client: MailClient;
  importPdf: ImportFile;
  importImage: ImportFile;
  now: () => Date;
}

interface RunContext extends ScanContext {
  settled: Set<string>;
}

interface RunProgress {
  messagesChecked: number;
  hasMore: boolean;
  error: string | null;
}

const NO_DOCUMENT = { kind: null, documentId: null } as const;

const errorMessage = (err: unknown): string => (err instanceof Error && err.message ? err.message : UNEXPECTED_ERROR);

const ledgerKey = (messageId: string, partId: string): string => `${messageId}/${partId}`;

export function selectPendingMessages(ids: string[], ledger: MailLedgerEntry[], max: number): PendingSelection {
  const outcomesByMessage = new Map<string, MailSyncOutcome[]>();
  for (const { messageId, outcome } of ledger) {
    outcomesByMessage.set(messageId, [...(outcomesByMessage.get(messageId) ?? []), outcome]);
  }
  const pending = ids.filter((id) => {
    const outcomes = outcomesByMessage.get(id);
    return !outcomes || outcomes.includes("failed");
  });
  return { batch: pending.slice(0, max), hasMore: pending.length > max };
}

const isRecognizedCouponError = (err: IngestionError): boolean =>
  err instanceof InvalidCouponError
  || err instanceof CouponImageTotalsError
  || err instanceof CouponImageMismatchError
  || err instanceof MissingPreviousCouponError;

const isOcrOutage = (err: unknown): boolean => err instanceof OcrFailedError || err instanceof OcrUnavailableError;

const recognizedKindOf = (err: IngestionError): ImportedFileKind | null => {
  if (err instanceof NoTransactionsError || err instanceof InvalidStatementDatesError) return "statement";
  if (isRecognizedCouponError(err)) return "coupon";
  if (err instanceof InvalidAutoCouponError) return "auto";
  if (err instanceof InvalidPayslipError) return "payslip";
  return null;
};

export function classifyImportError(err: unknown): ImportErrorOutcome {
  if (isOcrOutage(err)) return { outcome: "failed", detail: errorMessage(err), kind: null };
  if (err instanceof IngestionError) return { outcome: "skipped", detail: err.message, kind: recognizedKindOf(err) };
  return { outcome: "failed", detail: errorMessage(err), kind: null };
}

const readLedger = async (userId: Types.ObjectId, source: MailSource, ids: string[]): Promise<MailLedgerEntry[]> => {
  const docs = await MailAttachmentModel.find(
    { userId, source, messageId: { $in: ids } }, { messageId: 1, partId: 1, outcome: 1 },
  ).lean();
  return docs.map(({ messageId, partId, outcome }) => ({ messageId, partId, outcome: outcome as MailSyncOutcome }));
};

const settledKeys = (ledger: MailLedgerEntry[]): Set<string> =>
  new Set(ledger.filter(({ outcome }) => outcome !== "failed").map(({ messageId, partId }) => ledgerKey(messageId, partId)));

const recordPart = async (
  ctx: RunContext, message: MailMessage, partId: string, fileName: string, result: PartResult,
): Promise<void> => {
  await MailAttachmentModel.updateOne(
    { userId: ctx.userId, source: ctx.source, messageId: message.id, partId },
    { $set: { runId: ctx.runId, fileName, receivedAt: new Date(message.receivedAt), ...result, processedAt: ctx.now() } },
    { upsert: true },
  );
};

const importPart = async (importFile: ImportFile, ctx: RunContext, data: Uint8Array, fileName: string): Promise<PartResult> => {
  try {
    const { result, file } = await importFile({ userId: ctx.userId, data, fileName });
    return { outcome: result.status, kind: result.kind, documentId: file.id, detail: file.description };
  } catch (err) {
    return { ...classifyImportError(err), documentId: null };
  }
};

const downloadPart = async (ctx: RunContext, message: MailMessage, part: MailPdfPart): Promise<Uint8Array> => {
  try {
    return await ctx.client.downloadPart(message.id, part);
  } catch (err) {
    await recordPart(ctx, message, part.partId, part.fileName, { outcome: "failed", detail: errorMessage(err), ...NO_DOCUMENT });
    throw err;
  }
};

const processPart = async (
  importFile: ImportFile, ctx: RunContext, message: MailMessage, part: MailPdfPart,
): Promise<PartResult> => {
  if (part.size > MAX_PDF_BYTES) return { outcome: "skipped", detail: TOO_BIG_DETAIL, ...NO_DOCUMENT };
  const data = await downloadPart(ctx, message, part);
  return importPart(importFile, ctx, data, part.fileName);
};

const processParts = async (ctx: RunContext, message: MailMessage, parts: MailPdfPart[], importFile: ImportFile): Promise<void> => {
  for (const part of parts) {
    if (ctx.settled.has(ledgerKey(message.id, part.partId))) continue;
    await recordPart(ctx, message, part.partId, part.fileName, await processPart(importFile, ctx, message, part));
  }
};

const processMessage = async (ctx: RunContext, message: MailMessage): Promise<void> => {
  if (message.pdfParts.length === 0 && message.imageParts.length === 0) {
    await recordPart(ctx, message, NO_PDF_PART_ID, NO_PDF_FILE_NAME, { outcome: "skipped", detail: NO_PDF_DETAIL, ...NO_DOCUMENT });
    return;
  }
  await processParts(ctx, message, message.pdfParts, ctx.importPdf);
  await processParts(ctx, message, message.imageParts, ctx.importImage);
};

const scanMailbox = async (scan: ScanContext, maxMessages: number, progress: RunProgress): Promise<void> => {
  const ids = await scan.client.listMessageIds(MAIL_LIST_LIMIT);
  const ledger = await readLedger(scan.userId, scan.source, ids);
  const { batch, hasMore } = selectPendingMessages(ids, ledger, maxMessages);
  const ctx: RunContext = { ...scan, settled: settledKeys(ledger) };
  progress.hasMore = hasMore;
  for (const messageId of batch) {
    const message = await ctx.client.getMessage(messageId);
    progress.messagesChecked += 1;
    await processMessage(ctx, message);
  }
};

const closeQuietly = async (client: MailClient | null): Promise<void> => {
  await client?.close().catch(() => undefined);
};

const itemsOf = (userId: Types.ObjectId, runId: Types.ObjectId) =>
  MailAttachmentModel.find({ userId, runId }).sort({ processedAt: 1, _id: 1 });

export async function syncMail({
  userId, source, openClient, trigger, importPdf = importPdfFile, importImage = importCouponImage,
  maxMessages = MAIL_MAX_MESSAGES_PER_RUN, now = () => new Date(),
}: SyncMailDeps): Promise<MailSyncRunDTO> {
  const runId = new Types.ObjectId();
  const startedAt = now();
  const progress: RunProgress = { messagesChecked: 0, hasMore: false, error: null };
  let client: MailClient | null = null;
  try {
    client = await openClient();
    await scanMailbox({ userId, source, runId, client, importPdf, importImage, now }, maxMessages, progress);
  } catch (err) {
    progress.error = errorMessage(err);
  }
  await closeQuietly(client);
  const run = await MailSyncRunModel.create({
    _id: runId,
    userId,
    source,
    trigger,
    startedAt,
    finishedAt: now(),
    status: progress.error ? "error" : "ok",
    error: progress.error,
    messagesChecked: progress.messagesChecked,
    hasMore: progress.hasMore,
  });
  return toMailSyncRunDTO(run, await itemsOf(userId, runId));
}

const inFlight = new Map<string, Promise<MailSyncRunDTO>>();

export function runMailSync(
  userId: Types.ObjectId, source: MailSource, openClient: OpenMailClient, trigger: MailSyncTrigger,
): Promise<MailSyncRunDTO> {
  const key = `${userId.toString()}:${source}`;
  const current = inFlight.get(key);
  if (current) return current;
  const tracked = syncMail({ userId, source, openClient, trigger }).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, tracked);
  return tracked;
}

export async function findLastMailRun(userId: Types.ObjectId, source: MailSource): Promise<MailSyncRunDTO | null> {
  const run = await MailSyncRunModel.findOne({ userId, source }).sort({ startedAt: -1 });
  return run ? toMailSyncRunDTO(run, await itemsOf(userId, run._id)) : null;
}
