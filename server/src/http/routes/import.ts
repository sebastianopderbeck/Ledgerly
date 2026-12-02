import { Router, type Request } from "express";
import type { Options } from "multer";
import { HttpError, asyncHandler } from "../errors.js";
import { importPdf } from "../../import/importPdf.js";
import { importCouponImage } from "../../import/importCouponImage.js";
import { IngestionError } from "../../ingestion/errors.js";
import { userIdOf } from "../../auth/requireUser.js";
import { MAX_IMPORT_FILES } from "@ledgerly/shared";
import { importTradingExport } from "../../trading/importTradingExport.js";
import { uploadFiles } from "../uploadFile.js";
import { isImageFile } from "../../import/imageFiles.js";

const UNSUPPORTED_FILE = "Sólo se aceptan PDF, imágenes (PNG, JPG, HEIC), CSV o ZIP";
const ONE_AT_A_TIME = "Los PDF y las imágenes se suben de a uno";

const isPdf = (file: Express.Multer.File): boolean =>
  file.mimetype === "application/pdf" || /\.pdf$/i.test(file.originalname);

const isImage = (file: Express.Multer.File): boolean =>
  isImageFile({ mimeType: file.mimetype, fileName: file.originalname });

const isExportFile = (file: Express.Multer.File): boolean => /\.(csv|zip)$/i.test(file.originalname);

const acceptsImportFile: Options["fileFilter"] = (_req, file, cb) => {
  if (!isPdf(file) && !isImage(file) && !isExportFile(file)) {
    cb(new HttpError(400, UNSUPPORTED_FILE));
    return;
  }
  cb(null, true);
};

export const importRouter = Router();

const importDocument = async (req: Request, file: Express.Multer.File) => {
  const importFile = isPdf(file) ? importPdf : importCouponImage;
  const { result } = await importFile({
    userId: userIdOf(req),
    data: file.buffer,
    fileName: file.originalname,
    replace: req.query.replace === "true",
  });
  return result;
};

const importTrading = (req: Request, files: Express.Multer.File[]) =>
  importTradingExport({
    userId: userIdOf(req),
    files: files.map((file) => ({ name: file.originalname, data: file.buffer })),
  });

importRouter.post("/", uploadFiles(acceptsImportFile, MAX_IMPORT_FILES), asyncHandler(async (req, res) => {
  const files = (req.files ?? []) as Express.Multer.File[];
  if (files.length === 0) throw new HttpError(400, "Falta el archivo (campo 'file')");
  const isTradingUpload = files.every(isExportFile);
  if (!isTradingUpload && files.length > 1) throw new HttpError(400, ONE_AT_A_TIME);
  try {
    const result = isTradingUpload ? await importTrading(req, files) : await importDocument(req, files[0]);
    res.status(result.status === "duplicate" ? 200 : 201).json(result);
  } catch (err) {
    if (err instanceof IngestionError) throw new HttpError(422, err.message);
    throw err;
  }
}));
