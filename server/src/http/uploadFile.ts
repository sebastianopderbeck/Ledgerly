import type { RequestHandler } from "express";
import multer, { MulterError, type Options } from "multer";
import { MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE } from "@ledgerly/shared";
import { HttpError } from "./errors.js";

const FIRST_REJECTED_SIZE = MAX_UPLOAD_BYTES + 1;

const fileCountMessage = (maxFiles: number): string =>
  maxFiles === 1 ? "Subí un solo archivo" : `Subí hasta ${maxFiles} archivos`;

const multerHttpError = (err: MulterError, maxFiles: number): HttpError => {
  if (err.code === "LIMIT_FILE_SIZE") return new HttpError(413, UPLOAD_TOO_LARGE);
  if (err.code === "LIMIT_FILE_COUNT") return new HttpError(400, fileCountMessage(maxFiles));
  return new HttpError(400, "Subida inválida");
};

const runUpload = (
  fileFilter: Options["fileFilter"],
  maxFiles: number,
  pick: (upload: multer.Multer) => RequestHandler,
): RequestHandler => {
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: FIRST_REJECTED_SIZE, files: maxFiles }, fileFilter });
  const handler = pick(upload);
  return (req, res, next) => {
    handler(req, res, (err: unknown) => {
      if (err instanceof MulterError) {
        next(multerHttpError(err, maxFiles));
        return;
      }
      next(err);
    });
  };
};

export const uploadFiles = (fileFilter: Options["fileFilter"], maxFiles: number): RequestHandler =>
  runUpload(fileFilter, maxFiles, (upload) => upload.array("file", maxFiles));

export const uploadSingleFile = (fileFilter?: Options["fileFilter"]): RequestHandler =>
  runUpload(fileFilter, 1, (upload) => upload.single("file"));
