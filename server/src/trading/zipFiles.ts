import { type UnzipFileInfo, unzipSync } from "fflate";
import { IngestionError } from "../ingestion/errors.js";

export type UploadedFile = { name: string; data: Buffer };

const MACOS_FOLDER = "__MACOSX";
const MAX_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 20;
const ZIP_TOO_LARGE_MESSAGE = "El zip del export es demasiado grande";

const baseName = (path: string): string => path.split("/").pop() ?? path;

const isZip = (name: string): boolean => /\.zip$/i.test(name);

const isExportCsv = (path: string): boolean => {
  const segments = path.split("/");
  return (
    /\.csv$/i.test(path) &&
    !segments.includes(MACOS_FOLDER) &&
    !segments.some((segment) => segment.startsWith("."))
  );
};

const unzipCsvs = (data: Buffer): UploadedFile[] => {
  let acceptedEntries = 0;
  let acceptedBytes = 0;
  const filter = ({ name, originalSize }: UnzipFileInfo): boolean => {
    if (!isExportCsv(name)) return false;
    acceptedEntries += 1;
    acceptedBytes += originalSize;
    if (originalSize > MAX_ENTRY_BYTES || acceptedEntries > MAX_ENTRIES || acceptedBytes > MAX_TOTAL_BYTES) {
      throw new IngestionError(ZIP_TOO_LARGE_MESSAGE);
    }
    return true;
  };
  try {
    return Object.entries(unzipSync(new Uint8Array(data), { filter })).map(([path, content]) => ({
      name: baseName(path),
      data: Buffer.from(content),
    }));
  } catch (error) {
    if (error instanceof IngestionError) throw error;
    throw new IngestionError("No pude abrir el zip del export");
  }
};

export const expandUploads = (files: UploadedFile[]): UploadedFile[] =>
  files.flatMap((file) => (isZip(file.name) ? unzipCsvs(file.data) : [file]));
