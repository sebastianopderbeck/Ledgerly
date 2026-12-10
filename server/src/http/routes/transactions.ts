import { Router } from "express";
import type { FilterQuery, Types } from "mongoose";
import { userIdOf } from "../../auth/requireUser.js";
import { HttpError, asyncHandler } from "../errors.js";
import { TransactionModel, type TransactionDoc } from "../../db/models.js";
import { toTransactionDTO } from "../mappers.js";
import { parseYears, yearDateRanges } from "../yearFilter.js";

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string")
    : typeof value === "string" ? [value] : [];

function buildFilter(q: Record<string, unknown>, userId: Types.ObjectId): FilterQuery<TransactionDoc> {
  const filter: FilterQuery<TransactionDoc> = { userId };
  if (typeof q.currency === "string") filter.currency = q.currency;
  if (typeof q.issuer === "string") filter.issuer = q.issuer;
  if (typeof q.cardLabel === "string") filter.cardLabel = q.cardLabel;
  const categories = stringList(q.category);
  if (categories.length) filter.category = { $in: categories };
  if (q.installment === "true") filter.isInstallment = true;
  else if (q.installment === "false") filter.isInstallment = false;
  const searches = stringList(q.search);
  if (searches.length) filter.merchant = { $regex: searches.map(escapeRegex).join("|"), $options: "i" };
  if (typeof q.from === "string" || typeof q.to === "string") {
    filter.date = {};
    if (typeof q.from === "string") filter.date.$gte = new Date(q.from);
    if (typeof q.to === "string") filter.date.$lte = new Date(q.to);
  }
  const years = parseYears(q.year);
  if (years) filter.$or = yearDateRanges(years);
  return filter;
}

export const transactionsRouter = Router();

transactionsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const paginated = req.query.pageSize !== undefined;
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize ?? 50)));
    const filter = buildFilter(req.query as Record<string, unknown>, userIdOf(req));
    const cursor = TransactionModel.find(filter).sort({ date: -1 });
    const [items, total] = await Promise.all([
      paginated ? cursor.skip((page - 1) * pageSize).limit(pageSize) : cursor,
      TransactionModel.countDocuments(filter),
    ]);
    res.json({ items: items.map(toTransactionDTO), total, page: paginated ? page : 1, pageSize: paginated ? pageSize : total });
  }),
);

transactionsRouter.get(
  "/categories",
  asyncHandler(async (req, res) => {
    const categories = (await TransactionModel.distinct("category", { userId: userIdOf(req) })) as string[];
    res.json([...categories].sort((a, b) => a.localeCompare(b)));
  }),
);

transactionsRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const update: Record<string, unknown> = {};
    if (typeof req.body.category === "string") {
      update.category = req.body.category;
      update.categorySource = "manual";
    }
    if (typeof req.body.type === "string") update.type = req.body.type;
    const doc = await TransactionModel.findOneAndUpdate({ _id: req.params.id, userId: userIdOf(req) }, update, { new: true });
    if (!doc) throw new HttpError(404, "Transacción no encontrada");
    res.json(toTransactionDTO(doc));
  }),
);

transactionsRouter.post(
  "/delete",
  asyncHandler(async (req, res) => {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string")) {
      throw new HttpError(400, "ids debe ser un array de strings no vacío");
    }
    const result = await TransactionModel.deleteMany({ _id: { $in: ids }, userId: userIdOf(req) });
    res.json({ deleted: result.deletedCount });
  }),
);
