import { MAX_IMPORT_FILES, MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE, type TradingImportResultDTO } from "@ledgerly/shared";

export const IMPORT_PICKER_TYPES = [
  "application/pdf", "image/png", "image/jpeg", "text/csv", ".csv", "application/zip", ".zip",
];

const UNSUPPORTED_FILE = "Sólo se aceptan PDF, imágenes (PNG, JPG, HEIC), CSV o ZIP";
const ONE_AT_A_TIME = "Los PDF y las imágenes se suben de a uno";
const TOO_MANY_FILES = `Subí hasta ${MAX_IMPORT_FILES} archivos`;

const DOCUMENT_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/heic"];
const DOCUMENT_EXTENSIONS = /\.(pdf|png|jpe?g|heic)$/i;
const CSV_EXTENSION = /\.csv$/i;
const ZIP_EXTENSION = /\.zip$/i;

type ImportFileClass = "document" | "export" | "unsupported";

const classify = ({ type, name }: File): ImportFileClass => {
  if (DOCUMENT_TYPES.includes(type) || DOCUMENT_EXTENSIONS.test(name)) return "document";
  if (CSV_EXTENSION.test(name) || ZIP_EXTENSION.test(name)) return "export";
  return "unsupported";
};

export const checkImportSelection = (files: File[]): string | null => {
  const classes = files.map(classify);
  if (classes.includes("unsupported")) return UNSUPPORTED_FILE;
  if (files.some(({ size }) => size > MAX_UPLOAD_BYTES)) return UPLOAD_TOO_LARGE;
  if (files.length > 1 && classes.includes("document")) return ONE_AT_A_TIME;
  if (files.length > MAX_IMPORT_FILES) return TOO_MANY_FILES;
  return null;
};

const newMovementsLabel = (count: number): string =>
  `${count} ${count === 1 ? "movimiento nuevo" : "movimientos nuevos"}`;

const alreadyThereLabel = (count: number): string => `${count} ${count === 1 ? "ya estaba" : "ya estaban"}`;

export const tradingImportMessage = ({ status, nuevos, repetidos }: TradingImportResultDTO): string =>
  status === "duplicate"
    ? "Ese export de trading ya estaba importado"
    : `Trading: ${newMovementsLabel(nuevos)} (${alreadyThereLabel(repetidos)})`;
